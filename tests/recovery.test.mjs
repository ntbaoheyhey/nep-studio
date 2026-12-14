import test from 'node:test'
import assert from 'node:assert/strict'
import { recover, replacement } from '../lib/repair.mjs'
import { catalog, featured, occasions, byId } from '../lib/catalog.mjs'
import { plan, total, advise, unique, oneChange, layers } from '../lib/engine.mjs'
import { audit, arm } from '../scripts/pilot-audit.mjs'
const q = { first: 'work', second: 'dinner' }
const body = { chest: 81, waist: 64, hips: 92 }
test('one shared replacement restores fit across both occasions', () => {
  const r = recover(featured, { ...q, body })
  assert.deepEqual(r.wrong, ['b1'])
  assert.equal(r.evidence[0].distance, 1)
  const best = r.changes[0]
  assert.equal(best.to, 'b4')
  assert.equal(best.delta, -90000)
  assert.equal(best.fit.row.label, 'S')
  assert.equal(best.option.a[0], best.option.b[0])
  assert.equal(best.pending, false)
})
test('a constrained repair cannot relax a pin or silently drop the other look', () => {
  const r = recover(featured, { ...q, body, pins: ['b1'] })
  assert.deepEqual(r.locked, ['b1'])
  assert.equal(r.changes.length, 0)
  assert.equal(replacement(featured, { a: ['b4', 't1'], b: featured.b }), undefined)
  assert.equal(replacement(featured, { a: ['b4', 't2'], b: ['b4', 't2', 'o1'] }), undefined)
  assert.equal(recover(featured, { ...q, body: { chest: 200 } }).alternative, undefined)
})
test('budget gap, multi-piece replan and unknown size are distinct', () => {
  const p = recover(featured, { ...q, budget: 1700000 }).changes[0]
  assert.equal(p.to, 'o2')
  assert.equal(p.delta, -290000)
  assert.equal(p.pending, true)
  const many = recover(featured, { ...q, budget: 1150000 })
  assert.equal(many.changes.length, 0)
  assert.ok(many.alternative)
  const none = recover(featured, { ...q, budget: 500000 })
  assert.equal(none.gap, 615000)
  assert.equal(none.alternative, undefined)
  assert.equal(recover(featured, { ...q, owned: ['o1'], budget: 1050000 }), null)
})
test('independent single replacement oracle across 20 occasion pairs', () => {
  for (const first of Object.keys(occasions))
    for (const second of Object.keys(occasions)) {
      if (first === second) continue
      const seed = plan({ first, second }).options.at(-1)
      const budget = seed.spend - 1
      const found = recover(seed, { first, second, budget })
        .changes.map((c) => c.option.spend)
        .sort((a, b) => a - b)
      let oracle = []
      const union = unique(seed.a, seed.b)
      for (const id of union)
        for (const item of catalog) {
          if (item.category !== byId[id].category || union.includes(item.id)) continue
          if (seed.a.includes(id) && !item.occasions.includes(first)) continue
          if (seed.b.includes(id) && !item.occasions.includes(second)) continue
          const delta = item.price - byId[id].price
          if (delta < 0) oracle.push(seed.spend + delta)
        }
      assert.deepEqual(
        found,
        oracle.sort((a, b) => a - b),
      )
    }
})
const trial = () =>
  Array.from({ length: 12 }, (_, i) => {
    let token = 'shopper_' + i
    return {
      token,
      arm: arm(token, 'demo'),
      enrolled: 1,
      exposed: 2,
      closed: 18,
      returnWindowComplete: true,
      trigger: i % 2 ? 'recoverable' : 'none',
      capped: i === 1,
      layers: 2,
      retained: i === 0 ? ['b1/S', 't1/M', 'o1/L'] : [],
      marginBeforeInferenceUSD: i ? 0 : 20,
      fitAndFiltersVerified: true,
      plan: {
        ...featured,
        pins: [],
        owned: [],
        budget: 2000000,
        sizes: { b1: 'S', t1: 'M', o1: 'L' },
      },
    }
  })
test('offline pilot includes zero orders and matches exact retained sizes', () => {
  const rows = trial(),
    data = audit(rows, 12, 'demo', 0.12)
  assert.equal(data.denominator, 12)
  assert.equal(data.recoverableRate, 0.5)
  const g = rows[0].arm
  assert.equal(data[g].validRetainedRate, 1 / data[g].n)
  rows[0].retained[1] = 't1/S'
  assert.equal(audit(rows, 12, 'demo', 0.12)[g].validRetainedRate, 0)
  assert.equal(data.ittAfterInferenceUSD.interval, null)
})
test('pilot rejects enrollment loss, duplicates, missing assignment and open returns', () => {
  assert.throws(() => audit(trial(), 14, 'demo', 0.12))
  for (const change of [
    { token: 'shopper_2' },
    { returnWindowComplete: false },
    { arm: null },
    { closed: null },
  ]) {
    const rows = trial()
    Object.assign(rows[1], change)
    assert.throws(() => audit(rows, 12, 'demo', 0.12))
  }
})
test('Two names for the same occasion never count as a retained transition', () => {
  const rows = trial()
  rows[0].plan.second = rows[0].plan.first
  const d = audit(rows, rows.length, 'demo', 0.12)
  assert.equal(d[rows[0].arm].validRetainedRate, 0)
})
test('An owned XS-only match is eligible in repair even when store inventory is empty', () => {
  const p = byId.t5,
    first = p.occasions[0]
  const row = p.chart[0]
  const q = { first, second: '', owned: ['t5'], body: { chest: row.chest[0], waist: row.waist[0] } }
  const look = { a: ['b1', 't5'], b: [], first, second: '' }
  const result = recover(look, q)
  assert.ok(!result || !result.wrong.includes('t5'))
})
