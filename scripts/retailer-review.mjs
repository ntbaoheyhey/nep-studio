// Offline only. No customer identifiers, contact information or photographs.
import { readFileSync } from 'node:fs'
import { createPublicKey, verify } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { inventoryVersion, marginCheck } from './margin-check.mjs'
import { audit } from './pilot-audit.mjs'
import { byId, catalog } from '../lib/catalog.mjs'
function requireRow(ok, why) {
  if (!ok) throw Error(why)
}
const cents = (n) => Number.isSafeInteger(n) && n >= 0
const key = (sku, size) => sku + '/' + size
const sum = (rows, f) => rows.reduce((s, row) => s + f(row), 0)
const ids = (xs) => new Set(xs)
const string = (x) => typeof x === 'string' && x.length > 0
// Sign all fields that can affect accounting and randomization, independent of object property order.
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, ordered(value[k])]),
    )
  return value
}
export function attributionBytes(data) {
  const { signature, ...snapshot } = data
  return Buffer.from(JSON.stringify(ordered(snapshot)))
}
export function reconcile(data, merchantPublicKey = null, registeredDigest = null) {
  const {
    roster,
    seed,
    enrollment,
    orders,
    stock,
    usage,
    totals,
    layerCents,
    feeCents,
    returnWindowMs,
  } = data
  requireRow([stock, roster, orders, usage].every(Array.isArray) && stock.length, 'Missing ledger')
  requireRow(
    cents(layerCents) && cents(feeCents) && cents(returnWindowMs) && returnWindowMs > 0,
    'Invalid pilot terms',
  )
  const authenticated =
    !!merchantPublicKey &&
    typeof data.signature === 'string' &&
    verify(
      null,
      attributionBytes(data),
      createPublicKey(merchantPublicKey),
      Buffer.from(data.signature, 'base64'),
    )
  requireRow(
    authenticated || (!merchantPublicKey && data.synthetic === true && !data.signature),
    'Unauthenticated order attribution',
  )
  const times = new Map(roster.map((row) => [row.token, row]))
  requireRow(
    cents(data.serviceCents) && cents(data.includedLayers),
    'Specify included layers and service cost',
  )
  const tokens = ids(roster.map((x) => x.token))
  requireRow(tokens.size === enrollment && roster.length === enrollment, 'Reconcile enrollment')
  requireRow(
    orders.length === totals.lines && usage.length === totals.steps,
    'Missing order or inference rows',
  )
  const skus = new Map()
  for (const item of stock) {
    const k = key(item.sku, item.size)
    requireRow(
      !skus.has(k) &&
        byId[item.sku]?.chart.some((r) => r.label === item.size) &&
        byId[item.sku]?.price === item.priceVnd &&
        item.approved === true &&
        cents(item.units) &&
        byId[item.sku].chart.find((r) => r.label === item.size)?.units === item.units,
      'Stock snapshot differs from catalogue',
    )
    skus.set(k, item.units)
  }
  requireRow(skus.size === sum(catalog, (p) => p.chart.length), 'Incomplete frozen inventory')
  // Audit stock chronologically, independently of the shopper ledger's row order.
  // Stock from a return is sellable only after an explicit inspection event.
  const adjustments = data.stockEvents ?? []
  requireRow(Array.isArray(adjustments), 'Invalid inventory events')
  if (adjustments.length || totals.stockEvents !== undefined)
    requireRow(totals.stockEvents === adjustments.length, 'Inventory event count mismatch')
  const activity = orders.map((row) => ({
    at: row.purchasedAt,
    k: key(row.sku, row.size),
    delta: -1,
  }))
  const inspected = new Set(),
    events = new Set(),
    byLine = new Map(orders.map((row) => [row.line, row]))
  const horizon = roster.reduce((max, row) => Math.max(max, row.closed), 0)
  for (const e of adjustments) {
    const k = key(e.sku, e.size)
    requireRow(
      skus.has(k) &&
        e.approved === true &&
        string(e.id) &&
        !events.has(e.id) &&
        Number.isSafeInteger(e.at) &&
        e.at > (data.protocol?.fixedAt ?? 0) &&
        e.at <= horizon &&
        cents(e.units) &&
        e.units > 0,
      'Invalid inventory event',
    )
    events.add(e.id)
    if (e.kind === 'restocked-return') {
      const line = byLine.get(e.line)
      requireRow(
        e.units === 1 &&
          line?.returned === true &&
          key(line.sku, line.size) === k &&
          e.at >= line.deliveredAt &&
          e.at <= times.get(line.token)?.closed &&
          !inspected.has(e.line),
        'Unverified return restock',
      )
      inspected.add(e.line)
    } else requireRow(e.kind === 'delivery' && e.line === undefined, 'Unknown movement type')
    activity.push({ at: e.at, k, delta: e.units })
  }
  // Sales and losses outside the experiment affect stock but are never
  // credited as participant purchases. Reconcile movements independently.
  const external = data.externalDepletions ?? []
  requireRow(Array.isArray(external), 'Invalid nonparticipant inventory')
  if (external.length || totals.externalUnits !== undefined || totals.externalRows !== undefined) {
    requireRow(
      totals.externalRows === external.length &&
        totals.externalUnits === sum(external, (e) => e.units),
      'Reconcile nonparticipant depletion',
    )
  }
  for (const e of external) {
    const k = key(e.sku, e.size)
    requireRow(
      skus.has(k) &&
        e.approved === true &&
        string(e.id) &&
        !events.has(e.id) &&
        !byLine.has(e.id) &&
        Number.isSafeInteger(e.at) &&
        e.at > (data.protocol?.fixedAt ?? 0) &&
        e.at <= horizon &&
        cents(e.units) &&
        e.units > 0 &&
        !Object.hasOwn(e, 'token') &&
        ['outside-sale', 'damage', 'transfer-out'].includes(e.kind),
      'Invalid external depletion',
    )
    events.add(e.id)
    activity.push({ at: e.at, k, delta: -e.units, priority: 0 })
  }
  // Record only the requested sizes available when each shopper decided.
  // A simultaneous restock is not counted until after the decision and sale.
  const availability = new Map()
  for (const row of roster) {
    if (!row.plan) continue
    const at = row.plan.decidedAt ?? row.exposed
    requireRow(
      Number.isSafeInteger(at) && at >= row.exposed && at <= row.closed,
      'Invalid plan decision time',
    )
    activity.push({ at, decision: row, delta: -2 })
  }
  // A delivery must precede a sale. A tie cannot be used to rescue an oversale.
  for (const { k, delta, decision } of activity.sort(
    (a, b) => a.at - b.at || (a.priority ?? 1) - (b.priority ?? 1) || a.delta - b.delta,
  )) {
    if (decision) {
      const requested = Object.entries(decision.plan.sizes ?? {}).map(([sku, size]) => key(sku, size))
      availability.set(decision.token, new Set(requested.filter((x) => skus.get(x) > 0)))
      continue
    }
    const n = skus.get(k) + delta
    requireRow(cents(n), 'Missing or oversold SKU/size')
    skus.set(k, n)
  }
  const seen = new Set(),
    ledger = new Map(roster.map((row) => [row.token, { margin: 0, layers: 0, retained: new Set() }]))
  for (const row of orders) {
    const {
      token,
      line,
      sku,
      size,
      saleCents,
      refundCents,
      costCents,
      shippingCents,
      returnCostCents,
      returned,
    } = row
    const person = ledger.get(token),
      k = key(sku, size)
    requireRow(person && string(line) && !seen.has(line), 'Missing shopper or duplicate order line')
    requireRow(
      [saleCents, refundCents, costCents, shippingCents, returnCostCents].every(cents) &&
        refundCents <= saleCents &&
        typeof returned === 'boolean',
      'Invalid units or refund',
    )
    const buyer = times.get(token)
    requireRow(
      Number.isFinite(row.purchasedAt) &&
        row.purchasedAt >= buyer.exposed &&
        Number.isFinite(row.deliveredAt) &&
        row.deliveredAt >= row.purchasedAt &&
        buyer.closed >= row.deliveredAt + returnWindowMs,
      'Unobserved purchase or return window still open',
    )
    seen.add(line)
    person.margin += saleCents - refundCents - costCents - shippingCents - returnCostCents
    if (!returned && row.purchasedAt >= (buyer.plan?.decidedAt ?? buyer.exposed))
      person.retained.add(k)
  }
  requireRow(
    sum(orders, (x) => x.saleCents) === totals.salesCents &&
      sum(orders, (x) => x.refundCents) === totals.refundsCents &&
      sum(orders, (x) => x.costCents) === totals.merchandiseCents &&
      sum(orders, (x) => x.shippingCents) === totals.fulfillmentCents &&
      sum(orders, (x) => x.returnCostCents) === totals.returnsHandlingCents &&
      orders.filter((x) => x.returned).length === totals.returns,
    'Reconcile store totals',
  )
  const jobs = new Set()
  for (const { token, step, billed } of usage) {
    requireRow(
      tokens.has(token) && string(step) && !jobs.has(step) && typeof billed === 'boolean',
      'Unmatched or duplicate inference step',
    )
    jobs.add(step)
    if (billed) ledger.get(token).layers++
  }
  const billed = sum([...ledger.values()], (x) => x.layers)
  requireRow(billed === totals.billed, 'Reconcile provider invoice')
  const rows = roster.map((row) => {
    const l = ledger.get(row.token)
    requireRow(row.closed - row.exposed >= returnWindowMs, 'Open return window')
    // Always derive these from the two ledgers, including zero-purchase assignments.
    return {
      ...row,
      layers: l.layers,
      marginBeforeInferenceUSD: l.margin / 100,
      retained: [...l.retained],
    }
  })
  const results = audit(rows, enrollment, seed, layerCents / 100, availability)
  const feeUSDPerEligible = feeCents / 100 / enrollment
  // Merchant pays a bundled fee. Only the vendor pays the included rendering cost.
  requireRow(billed <= data.includedLayers, 'Included layer cap exceeded')
  const vendorContributionUSD = (feeCents - data.serviceCents - billed * layerCents) / 100
  const design = marginCheck(data, rows, registeredDigest)
  const interval = design?.intervalUSD
  const commercialSignal =
    !interval ||
    !authenticated ||
    !Array.isArray(data.externalDepletions) ||
    !Number.isSafeInteger(totals.externalUnits) ||
    !Number.isSafeInteger(totals.externalRows) ||
    data.synthetic !== false
      ? 'insufficient data'
      : interval[0] > feeUSDPerEligible
        ? 'above cost'
        : interval[1] < feeUSDPerEligible
          ? 'below cost'
          : 'inconclusive'
  return {
    authenticated,
    inventoryVersion: inventoryVersion(stock),
    inventoryEvents: events.size,
    enrollment,
    billed,
    orders: orders.length,
    returns: totals.returns,
    feeUSDPerEligible,
    merchantDeltaNetOfFeeUSD: results.ittMerchantBeforeFeeUSD.delta - feeUSDPerEligible,
    vendorContributionUSD,
    commercialSignal,
    design,
    results,
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(
    JSON.stringify(
      reconcile(
        JSON.parse(readFileSync(process.argv[2], 'utf8')),
        process.argv[3] ? readFileSync(process.argv[3]) : null,
        process.argv[4],
      ),
      null,
      2,
    ),
  )
}
