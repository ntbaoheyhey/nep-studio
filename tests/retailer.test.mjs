import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { reconcile } from '../scripts/retailer-review.mjs'
const sample = () => JSON.parse(readFileSync('docs/retailer-fixture.json', 'utf8'))
test('Reconcile retained purchases against frozen SKUs, size, returns and provider invoice including nonbuyers', () => {
  const data = sample()
  const r = reconcile(data)
  assert.equal(r.enrollment, 6)
  assert.equal(r.commercialSignal, 'insufficient data')
  assert.equal(r.billed, 3)
  const group = data.roster[0].arm
  assert.equal(r.results[group].validRetainedRate, 1 / r.results[group].n)
  assert.equal(r.results[group].afterInference, (48 - 0.36) / r.results[group].n)
  data.orders[0].returned = true
  data.totals.returns++
  assert.equal(reconcile(data).results[group].validRetainedRate, 0)
  assert.doesNotMatch(JSON.stringify(r), /token|shopper_|order-/)
})
test('Reject nonreconciled money, stock, assignments, duplicated rows and immature windows', () => {
  for (const change of [
    (x) => x.usage.pop(),
    (x) => x.roster.pop(),
    (x) => x.orders.pop(),
    (x) => x.totals.salesCents++,
    (x) => x.totals.refundsCents++,
    (x) => x.totals.billed++,
    (x) => (x.orders[0].line = x.orders[1].line),
    (x) => (x.usage[2].step = x.usage[1].step),
    (x) => (x.stock[0].units = 0),
    (x) => x.stock[1].priceVnd++,
    (x) => (x.orders[0].token = 'absent'),
    (x) => (x.roster[2].closed = x.roster[2].exposed + 1),
  ]) {
    const x = sample()
    change(x)
    assert.throws(() => reconcile(x))
  }
})
test('Merchant fee includes inference, vendor covers billed layers, last delivery controls return cutoff', () => {
  const data = sample()
  const first = reconcile(data)
  data.layerCents *= 2
  const next = reconcile(data)
  assert.equal(first.merchantDeltaNetOfFeeUSD, next.merchantDeltaNetOfFeeUSD)
  assert.equal(first.vendorContributionUSD, 63.64)
  assert.ok(next.vendorContributionUSD < first.vendorContributionUSD)
  data.orders[0].deliveredAt = data.roster[0].closed - 10
  assert.throws(() => reconcile(data), /return window/)
})
test('Reject a missing unsold size even when invoices and orders reconcile', () => {
  const data = sample()
  data.stock.pop()
  assert.throws(() => reconcile(data), /Incomplete frozen inventory/)
})
test('Reconcile independent COGS, shipping and return processing cost totals', () => {
  for (const key of ['costCents', 'shippingCents', 'returnCostCents']) {
    const data = sample()
    data.orders[0][key] += 10000
    assert.throws(() => reconcile(data), /Reconcile store totals/)
  }
})
test('External Ed25519 attestation binds each order and layer to its actual assignment', async () => {
  const { sign, generateKeyPairSync } = await import('node:crypto')
  const { attributionBytes } = await import('../scripts/retailer-review.mjs')
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const verifier = publicKey.export({ type: 'spki', format: 'pem' })
  const x = sample()
  x.synthetic = false
  assert.throws(() => reconcile(x), /Unauthenticated/)
  x.signature = sign(null, attributionBytes(x), privateKey).toString('base64')
  assert.equal(reconcile(x, verifier).authenticated, true)
  x.orders[0].token = x.roster[1].token
  assert.throws(() => reconcile(x, verifier), /Unauthenticated/)
})
test('Precommitted margin guard rejects a changed design, late freeze and outliers, and withholds sparse verdicts', async () => {
  const { marginCheck, protocolDigest } = await import('../scripts/margin-check.mjs')
  const x = sample()
  x.protocol = { fixedAt: 1, floorCents: -500, ceilingCents: 5000, effectCents: 1000 }
  assert.throws(() => reconcile(x, null, protocolDigest(x)), /outside bounds/)
  x.protocol.floorCents = -1000
  const digest = protocolDigest(x)
  const small = reconcile(x, null, digest)
  assert.equal(small.design.intervalUSD, null)
  assert.equal(small.commercialSignal, 'insufficient data')
  assert.ok(small.design.requiredPerArm > 100)
  const rows = Array.from({ length: 2 * small.design.requiredPerArm }, (_, i) => ({
    arm: i % 2 ? 'rescue' : 'control',
    enrolled: 2,
    marginBeforeInferenceUSD: i % 2 ? 12 : 0,
  }))
  x.enrollment = rows.length
  assert.throws(() => marginCheck(x, rows, digest), /mismatch/)
  const frozen = protocolDigest(x)
  assert.ok(marginCheck(x, rows, frozen).intervalUSD[0] > 0)
  rows[1].marginBeforeInferenceUSD = 5000
  assert.throws(() => marginCheck(x, rows, frozen), /outside/)
  rows[1].marginBeforeInferenceUSD = 0
  rows[1].enrolled = 1
  assert.throws(() => marginCheck(x, rows, frozen), /freeze/)
})
test('A ledger cannot count retained success if a second-side pin or exclusion failed', () => {
  for (const patch of [{ nextPins: ['o6'] }, { exclude: ['t1'] }]) {
    const x = sample()
    Object.assign(x.roster[0].plan, patch)
    assert.equal(reconcile(x).results[x.roster[0].arm].validRetainedRate, 0)
  }
})
test('Explicit null means unlimited spend and only an omitted or malformed budget invalidates the budget field', () => {
  for (const budget of [null, undefined, 0, -1, 'unlimited', 2000000]) {
    const x = sample()
    x.roster[0].plan.budget = budget
    const r = reconcile(x).results[x.roster[0].arm]
    assert.equal(r.validRetainedRate, budget === null || budget === 2000000 ? 1 / r.n : 0)
  }
})
test('Signed inventory supports a tenth sale only after a delivery, plus a single checked return', async () => {
  const x = sample()
  const { protocolDigest, inventoryVersion } = await import('../scripts/margin-check.mjs')
  const { generateKeyPairSync, sign } = await import('node:crypto')
  const { attributionBytes } = await import('../scripts/retailer-review.mjs')
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const key = publicKey.export({ type: 'spki', format: 'pem' })
  const source = x.orders[0]
  const version = inventoryVersion(x.stock)
  x.stock.reverse()
  assert.equal(inventoryVersion(x.stock), version)
  const frozen = protocolDigest(x)
  x.stock[0].units++
  assert.notEqual(protocolDigest(x), frozen)
  x.stock[0].units--
  for (let i = 0; i < 8; i++) {
    x.orders.push({ ...source, line: 'extra-' + i, purchasedAt: 200 + i })
    x.totals.salesCents += source.saleCents
    x.totals.merchandiseCents += source.costCents
    x.totals.fulfillmentCents += source.shippingCents
    x.totals.lines++
  }
  assert.throws(() => reconcile(x), /oversold/)
  x.stockEvents = [
    { id: 'supply', approved: true, kind: 'delivery', sku: 'b1', size: 'S', units: 1, at: 210 },
  ]
  x.totals.stockEvents = 1
  assert.throws(() => reconcile(x), /oversold/)
  x.stockEvents[0].at = 130
  assert.equal(reconcile(x).inventoryEvents, 1)
  x.stockEvents[0] = { ...x.stockEvents[0], kind: 'restocked-return', line: 'order-3' }
  assert.throws(() => reconcile(x), /Unverified/)
  x.stockEvents[0].at = 90000000
  x.orders.at(-1).purchasedAt = 90000001
  x.orders.at(-1).deliveredAt = 90000002
  x.roster[0].closed += 86400000
  x.synthetic = false
  const signed = () => {
    x.signature = sign(null, attributionBytes(x), privateKey).toString('base64')
    return reconcile(x, key)
  }
  assert.equal(signed().inventoryVersion, version)
  x.stockEvents.push({ ...x.stockEvents[0], id: 'second' })
  x.totals.stockEvents++
  assert.throws(() => reconcile(x, key), /Unauthenticated/)
  assert.throws(signed, /Unverified/)
})
test('An opening stockout counts only if replenished before the actual decision and retained in the correct size', () => {
  const x = sample(),
    r = x.roster[0]
  const purchase = x.orders.find((row) => row.sku === 't1')
  purchase.sku = 't5'
  purchase.size = 'XS'
  r.plan.a[1] = 't5'
  r.plan.b[1] = 't5'
  r.plan.sizes.t5 = 'XS'
  r.plan.budget = null
  delete r.plan.sizes.t1
  x.totals.stockEvents = 1
  x.stockEvents = [
    { id: 'new-batch', kind: 'delivery', approved: true, sku: 't5', size: 'XS', units: 1, at: 55 },
  ]
  for (const [at, ok] of [
    [50, false],
    [55, false],
    [56, true],
    [101, false],
  ]) {
    r.plan.decidedAt = at
    const arm = reconcile(x).results[r.arm]
    assert.equal(arm.validRetainedRate, ok ? 1 / arm.n : 0)
  }
  r.plan.decidedAt = r.exposed - 1
  assert.throws(() => reconcile(x), /decision time/)
})
test('Nonparticipants consume variant stock without changing pilot attribution or realized totals', () => {
  const x = sample()
  const avg = reconcile(x).results.ittMerchantBeforeFeeUSD.delta
  const movement = {
    id: 'pos-sale',
    sku: 't2',
    size: 'M',
    at: 19,
    approved: true,
    units: 2,
    kind: 'outside-sale',
  }
  x.externalDepletions = [movement]
  x.totals.externalRows = 1
  x.totals.externalUnits = 2
  assert.equal(reconcile(x).results.ittMerchantBeforeFeeUSD.delta, avg)
  movement.units = 3
  assert.throws(() => reconcile(x), /Reconcile nonparticipant/)
  x.totals.externalUnits = 3
  assert.throws(() => reconcile(x), /oversold/)
  x.stockEvents = [
    { id: 'late', sku: 't2', size: 'M', kind: 'delivery', at: 21, approved: true, units: 3 },
  ]
  x.totals.stockEvents = 1
  assert.throws(() => reconcile(x), /oversold/)
  x.stockEvents[0].at = 18
  assert.equal(reconcile(x).inventoryEvents, 2)
  movement.token = x.roster[0].token
  assert.throws(() => reconcile(x), /external depletion/)
})
test('A purchase before an explicit decision only affects realized margin, never retained success', () => {
  const x = sample(),
    row = x.roster[0]
  const before = reconcile(x)
  delete row.plan.decidedAt
  assert.throws(() => reconcile(x), /decision time/)
  row.plan.decidedAt = 101
  const next = reconcile(x)
  assert.equal(next.results[row.arm].validRetainedRate, 0)
  assert.equal(
    next.results.ittMerchantBeforeFeeUSD.delta,
    before.results.ittMerchantBeforeFeeUSD.delta,
  )
})
test('Verified status never overrides recorded pants, layering, pin or date exclusions', () => {
  for (const constraints of [
    { layer: 'on' },
    { nextLayer: 'off' },
    { noOuter: true },
    { repeat: true },
    { avoid: ['Merlot'] },
    { excludeByOccasion: { work: ['t1'] } },
    { nextPins: ['t5'] },
  ]) {
    const x = sample()
    Object.assign(x.roster[0].plan, constraints)
    assert.equal(reconcile(x).results[x.roster[0].arm].validRetainedRate, 0)
  }
  const x = sample(),
    r = x.roster[0]
  r.plan.a[0] = r.plan.b[0] = 'b2'
  r.plan.sizes.b2 = 'S'
  x.orders[0].sku = 'b2'
  assert.ok(reconcile(x).results[r.arm].validRetainedRate > 0)
  r.plan.onlyPants = true
  assert.equal(reconcile(x).results[r.arm].validRetainedRate, 0)
})
