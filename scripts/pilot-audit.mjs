// Offline only. No live customer tracking. The independent enrollment count is mandatory.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { byId } from '../lib/catalog.mjs'
import { combinations, oneChange, unique } from '../lib/engine.mjs'
const requireValue = (ok, reason) => {
  if (!ok) throw Error(reason)
}
export function arm(token, seed) {
  return createHash('sha256')
    .update(seed + '|' + token)
    .digest()[0] < 128
    ? 'control'
    : 'rescue'
}
const ratio = (x, y) => (y ? x / y : null)
const mean = (a) =>
  ratio(
    a.reduce((a, b) => a + b, 0),
    a.length,
  )
function contrast(left, right) {
  const a = mean(left),
    b = mean(right)
  if (a === null || b === null) return null
  const delta = b - a
  if (left.length < 30 || right.length < 30) return { delta, interval: null }
  const sq = (x, m) => x.reduce((s, n) => s + (n - m) ** 2, 0) / (x.length * (x.length - 1))
  const width = 1.96 * Math.sqrt(sq(left, a) + sq(right, b))
  return { delta, interval: width > 0 ? [delta - width, delta + width] : null }
}
function validBasket(r, available) {
  if (!r.plan) return false
  const { a, b, sizes, owned, budget, pins, first, second, nextPins = [], exclude = [] } = r.plan
  const held = new Set(r.retained)
  if (
    first === second ||
    !Array.isArray(pins) ||
    !Array.isArray(owned) ||
    !sizes ||
    typeof sizes !== 'object'
  )
    return false
  if (
    !Array.isArray(a) ||
    !Array.isArray(b) ||
    (budget !== null && (!Number.isSafeInteger(budget) || budget < 0)) ||
    !oneChange(a, b) ||
    !pins.every((id) => a.includes(id)) ||
    !Array.isArray(nextPins) ||
    !nextPins.every((id) => b.includes(id)) ||
    !Array.isArray(exclude) ||
    exclude.some((id) => a.includes(id) || b.includes(id))
  )
    return false
  const ids = unique(a, b)
  // Run the very same eligibility rules as the shopper planner. Inventory
  // is checked using the independent decision-time snapshot below.
  const plan = r.plan
  if (plan.repeat || !ids.every((id) => typeof id === 'string' && byId[id]?.id === id)) return false
  if (
    ['layer', 'nextLayer'].some(
      (k) => plan[k] !== undefined && !['auto', 'on', 'off'].includes(plan[k]),
    )
  )
    return false
  for (const [items, oc, rules, required] of [
    [a, first, plan.layer || 'auto', pins],
    [b, second, plan.nextLayer || (plan.layer === 'off' ? 'off' : 'auto'), nextPins],
  ]) {
    if (![2, 3].includes(items.length)) return false
    const matching = combinations(oc, { ...plan, body: {}, owned: ids, layer: rules }, required)
    if (
      !matching.some((x) => x.ids.length === items.length && x.ids.every((id, i) => id === items[i]))
    )
      return false
  }
  // Only accept a pre-verified, complete plan on the frozen demonstration catalogue.
  const bought = ids.filter((id) => !owned.includes(id))
  return (
    r.fitAndFiltersVerified === true &&
    bought.length > 0 &&
    bought.every(
      (id) =>
        byId[id].chart.some(
          (s) =>
            s.label === sizes[id] && (available ? available.has(id + '/' + s.label) : s.units > 0),
        ) && held.has(id + '/' + sizes[id]),
    ) &&
    (budget === null || bought.reduce((n, id) => n + byId[id].price, 0) <= budget)
  )
}
export function audit(rows, enrollment, seed, layerUsd, availability) {
  requireValue(
    Number.isInteger(enrollment) && enrollment > 0 && rows.length === enrollment,
    'Reconcile all enrolled shoppers first',
  )
  requireValue(
    seed && Number.isFinite(layerUsd) && layerUsd >= 0,
    'Precommit assignment seed and layer cost',
  )
  const seen = new Set(),
    groups = { control: [], rescue: [] }
  for (const r of rows) {
    requireValue(
      /^[a-z0-9_-]{8,64}$/i.test(r.token) && !seen.has(r.token),
      'Missing or duplicate pseudonym',
    )
    seen.add(r.token)
    requireValue(r.arm === arm(r.token, seed), 'Missing or inconsistent assignment')
    requireValue(
      Number.isFinite(r.enrolled) &&
        r.enrolled > 0 &&
        Number.isFinite(r.exposed) &&
        r.exposed > r.enrolled &&
        Number.isFinite(r.closed) &&
        r.closed > r.exposed &&
        r.returnWindowComplete === true,
      'Incomplete follow-up',
    )
    requireValue(
      ['none', 'unrecoverable', 'recoverable'].includes(r.trigger) &&
        typeof r.capped === 'boolean' &&
        Number.isSafeInteger(r.layers) &&
        r.layers >= 0 &&
        Number.isFinite(r.marginBeforeInferenceUSD) &&
        Array.isArray(r.retained),
      'Invalid observation',
    )
    groups[r.arm].push({
      merchantMargin: r.marginBeforeInferenceUSD,
      margin: r.marginBeforeInferenceUSD - r.layers * layerUsd,
      success: +validBasket(r, availability?.get(r.token)),
      trigger: r.trigger,
      cap: +r.capped,
    })
  }
  const all = Object.values(groups).flat()
  const triggered = (x) => x.filter((o) => o.trigger === 'recoverable')
  const summary = (x) => ({
    n: x.length,
    firstRecoverable: triggered(x).length,
    validRetainedRate: mean(x.map((o) => o.success)),
    merchantBeforeFee: mean(x.map((o) => o.merchantMargin)),
    afterInference: mean(x.map((o) => o.margin)),
    capRate: mean(x.map((o) => o.cap)),
  })
  const compare = (fn, k) =>
    contrast(...['control', 'rescue'].map((g) => fn(groups[g]).map((o) => o[k])))
  requireValue(groups.control.length && groups.rescue.length, 'Both arms required')
  return {
    denominator: all.length,
    recoverableRate: triggered(all).length / all.length,
    noSolutionRate: all.filter((o) => o.trigger === 'unrecoverable').length / all.length,
    control: summary(groups.control),
    rescue: summary(groups.rescue),
    ittMerchantBeforeFeeUSD: compare((x) => x, 'merchantMargin'),
    ittAfterInferenceUSD: compare((x) => x, 'margin'),
    ittRetention: compare((x) => x, 'success'),
    firstTriggerRetention: compare(triggered, 'success'),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let [, , file, n, seed, cost] = process.argv
  console.log(
    JSON.stringify(
      audit(JSON.parse(readFileSync(file, 'utf8')), Number(n), seed, Number(cost)),
      null,
      2,
    ),
  )
}
