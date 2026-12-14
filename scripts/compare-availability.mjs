// Synthetic stress test. Count each schedule/profile/stock configuration once.
// Use the minimum viable budget, without repeating rows at multiple price caps.
import assert from 'node:assert/strict'
import { catalog, occasions } from '../lib/catalog.mjs'
import { combinations, cost, oneChange, plan, total } from '../lib/engine.mjs'

const labels = [...new Set(catalog.map((p) => p.brand))]
const profiles = [
  { chest: 81, waist: 64, hips: 92 },
  { chest: 86, waist: 68, hips: 92 },
  { chest: 98, waist: 80, hips: 104 },
  { chest: 110, waist: 90, hips: 114 },
]
const rows = []
function ordered(occasion, q) {
  return combinations(occasion, q)
    .map((x) => ({ ...x, price: cost(x.ids, q.owned) }))
    .sort(
      (a, b) => a.price - b.price || b.score - a.score || a.ids.join().localeCompare(b.ids.join()),
    )
}
// A stronger heuristic can start with either occasion, or try three starts per side.
function extending(left, right, owned, k) {
  let best = Infinity
  for (const a of left.slice(0, k))
    for (const b of right)
      if (oneChange(a.ids, b.ids)) best = Math.min(best, total({ a: a.ids, b: b.ids }, owned))
  return best
}
function describe(list, method) {
  const possible = list.filter((x) => isFinite(x.optimum))
  const solved = possible.filter((x) => isFinite(x[method]))
  const cheaper = solved.filter((x) => x[method] > x.optimum)
  return {
    solved: solved.length,
    missed: possible.length - solved.length,
    sameMinimum: solved.length - cheaper.length,
    strictlyCheaperWithJoint: cheaper.length,
    maxGapVnd: Math.max(0, ...cheaper.map((x) => x[method] - x.optimum)),
  }
}
const stats = []
for (const missing of [null, ...labels]) {
  const group = []
  for (const [i, first] of Object.keys(occasions).entries())
    for (const second of Object.keys(occasions).slice(i + 1))
      for (const body of profiles)
        for (const owned of [[], ['t1'], ['b1'], ['b3', 't3']]) {
          // A missing label cannot be bought, but owned items remain wearable.
          const exclude = catalog
            .filter((p) => p.brand === missing && !owned.includes(p.id))
            .map((p) => p.id)
          const q = { first, second, owned, body, exclude }
          const a = ordered(first, q),
            b = ordered(second, q)
          const optimum = plan(q).options[0]?.spend ?? Infinity
          const either = (k) => Math.min(extending(a, b, owned, k), extending(b, a, owned, k))
          const one = either(1),
            three = either(3)
          assert.ok(optimum <= three && three <= one)
          assert.equal(optimum, extending(a, b, owned, a.length))
          rows.push({ optimum, one, three })
          group.push({ optimum, one, three })
        }
  stats.push({
    unavailableLabel: missing,
    cases: group.length,
    jointSolved: group.filter((x) => isFinite(x.optimum)).length,
    cheapestEitherSide: describe(group, 'one'),
    threeStartsEitherSide: describe(group, 'three'),
  })
}
console.log(
  JSON.stringify(
    {
      synthetic: true,
      unit: 'Unordered occasion pair × body × owned list × unavailable label. No repeated budget cutoffs.',
      cases: rows.length,
      jointSolved: rows.filter((x) => isFinite(x.optimum)).length,
      cheapestEitherSide: describe(rows, 'one'),
      threeStartsEitherSide: describe(rows, 'three'),
      stats,
    },
    null,
    2,
  ),
)
