// Both methods must satisfy the same one-change rule, sizes, wardrobe and budget.
// The baseline locks a cheapest first look, then picks its cheapest valid extension.
import { occasions } from '../lib/catalog.mjs'
import { combinations, oneChange, cost, total, plan } from '../lib/engine.mjs'
import assert from 'node:assert/strict'
const summary = {
  cases: 0,
  greedyFeasible: 0,
  jointFeasible: 0,
  greedyTraps: 0,
  cheaperAtEqualConstraints: 0,
  sameCost: 0,
}
let example
for (const first in occasions)
  for (const second in occasions)
    if (first !== second)
      for (const body of [
        {},
        { chest: 81, waist: 64, hips: 92 },
        { chest: 86, waist: 68, hips: 92 },
        { chest: 98, waist: 80, hips: 104 },
        { chest: 110, waist: 90, hips: 114 },
      ])
        for (const owned of [[], ['t1'], ['b1'], ['b3', 't3']]) {
          const f = { first, second, owned, body }
          const a = combinations(first, f).sort(
            (x, y) =>
              cost(x.ids, owned) - cost(y.ids, owned) ||
              y.score - x.score ||
              x.ids.join().localeCompare(y.ids.join()),
          )[0]?.ids
          const baseline = (a ? combinations(second, f) : [])
            .filter((x) => oneChange(a, x.ids))
            .map((x) => ({ a, b: x.ids, price: total({ a, b: x.ids }, owned) }))
            .sort((x, y) => x.price - y.price)[0]
          const joint = plan(f).options[0]
          for (const budget of [800000, 1200000, 1600000, 2000000]) {
            summary.cases++
            const feasible = baseline?.price <= budget
            if (feasible) summary.greedyFeasible++
            if (feasible) assert.ok(joint.spend <= baseline.price)
            if (joint?.spend <= budget) {
              summary.jointFeasible++
              if (!feasible) summary.greedyTraps++
              else if (joint.spend === baseline.price) summary.sameCost++
              else {
                summary.cheaperAtEqualConstraints++
                if (!example || example.saving < baseline.price - joint.spend)
                  example = {
                    query: { ...f, budget },
                    baseline,
                    chosen: { a: joint.a, b: joint.b, price: joint.spend },
                    saving: baseline.price - joint.spend,
                  }
              }
            }
          }
        }
console.log(JSON.stringify({ synthetic: true, summary, example }, null, 2))
