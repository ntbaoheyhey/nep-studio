// Exhaustive fixture study, not shopper behavior or a representative distribution.
import { occasions } from '../lib/catalog.mjs'
import { combinations, plan, cost, oneChange, total } from '../lib/engine.mjs'
import { recover } from '../lib/repair.mjs'
import assert from 'node:assert/strict'
const scenarios = [
  {},
  { chest: 81, waist: 64, hips: 92 },
  { chest: 86, waist: 68, hips: 92 },
  { chest: 98, waist: 80, hips: 104 },
  { chest: 110, waist: 90, hips: 114 },
]
const wardrobes = [[], ['t1'], ['b1'], ['b3', 't3']]
const prices = [800000, 1200000, 1600000, 2000000]
const s = {
  cases: 0,
  independentWithinBudget: 0,
  independentWithOneChange: 0,
  jointWithOneChange: 0,
  extraFeasible: 0,
  noFeasiblePair: 0,
  strictPremium: 0,
  samePriceAsUnrestricted: 0,
  overLimitWithAPlan: 0,
  repairable: 0,
  repeatWithinBudget: 0,
  repeatWorksWhenOneFails: 0,
  distinctWorksWhenOneFails: 0,
}
for (const first of Object.keys(occasions))
  for (const second of Object.keys(occasions))
    if (first !== second) {
      for (const body of scenarios)
        for (const owned of wardrobes) {
          const filters = { first, second, owned, body }
          const pick = (k) =>
            combinations(k, filters).sort(
              (x, y) =>
                cost(x.ids, owned) - cost(y.ids, owned) ||
                y.score - x.score ||
                x.ids.join().localeCompare(y.ids.join()),
            )[0]?.ids
          const a = pick(first),
            b = pick(second)
          const unconstrainedBudget = plan(filters)
          for (const budget of prices) {
            s.cases++
            const q = { ...filters, budget },
              p = plan(q)
            const rep = p.choices?.repeat?.spend <= budget
            if (rep) s.repeatWithinBudget++
            if (rep && !p.options.length) s.repeatWorksWhenOneFails++
            if (p.choices?.distinct?.spend <= budget && !p.options.length)
              s.distinctWorksWhenOneFails++
            const cheap = !!a && !!b && total({ a, b }, owned) <= budget
            const packed = cheap && oneChange(a, b)
            if (cheap) s.independentWithinBudget++
            if (packed) s.independentWithOneChange++
            if (p.options.length) {
              s.jointWithOneChange++
              if (!packed) s.extraFeasible++
              else assert.ok(p.min <= total({ a, b }, owned))
              if (p.min > p.baseline) s.strictPremium++
              else s.samePriceAsUnrestricted++
              const start = unconstrainedBudget.options.at(-1)
              if (start.spend > budget) {
                s.overLimitWithAPlan++
                if (recover(start, q, p)?.changes.length) s.repairable++
              }
            } else {
              assert.ok(!packed)
              s.noFeasiblePair++
            }
          }
        }
    }
console.log(JSON.stringify(s, null, 2))
