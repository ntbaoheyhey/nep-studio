import { test } from 'node:test'
import assert from 'node:assert/strict'
import { phoneTrial } from '../scripts/phone-trial.mjs'
// Fabricated test records, never mix these with study observations.
const sample = (n) =>
  Array.from({ length: n }, (_, i) => ({
    caseId: 'sample_' + i,
    language: i % 2 ? 'en' : 'vi',
    physicalPhone: true,
    live: true,
    cold: true,
    mode: 'automatic',
    consented: true,
    understood: i > 0,
    discoveryMs: 20000,
    outcome: 'success',
    planned: 2,
    elapsedMs: 1000 * (i + 1),
    independentReview: true,
    scores: { identity: 'pass', color: 'pass', shape: 'pass', previous: i ? 'pass' : 'fail' },
  }))
test('Phone trial: retain dropouts, split cold and warm by depth, withhold small sample percentiles', () => {
  const arr = sample(24)
  arr[20].cold = false
  arr[21].outcome = 'failure'
  arr[22].outcome = 'capped'
  arr[23].outcome = 'abandoned'
  const report = phoneTrial(arr, 24)
  const g = report.groups['automatic-cold-2']
  assert.deepEqual([g.assigned, g.completed, g.failed, g.capped, g.abandoned], [23, 20, 1, 1, 1])
  assert.equal(g.p95Ms, 19000)
  assert.equal(g.ratings.previous.passed, 19)
  assert.equal(report.groups['automatic-reused-2'].medianMs, null)
  assert.equal(report.discovery.vi.understoodWithin90s, 11)
  assert.doesNotMatch(JSON.stringify(report), /sample_/)
})
test('Missing consent, live runs, enrollment and independent review cannot be backfilled', () => {
  for (const field of ['independentReview', 'physicalPhone', 'consented', 'live']) {
    const rows = sample(2)
    rows[0][field] = false
    assert.throws(() => phoneTrial(rows, 2))
  }
  assert.throws(() => phoneTrial(sample(1), 2))
})
test('Single garment ratings have no previous layer, multiple garments require one', () => {
  const rows = sample(1)
  rows[0].planned = 1
  assert.throws(() => phoneTrial(rows, 1))
  rows[0].scores.previous = 'na'
  assert.equal(phoneTrial(rows, 1).groups['automatic-cold-1'].ratings.previous.assessed, 0)
  rows[0].planned = 2
  assert.throws(() => phoneTrial(rows, 1))
})

test('Automatic and manual approval clocks never share percentiles or sample thresholds', () => {
  const rows = sample(40)
  for (const row of rows.slice(20)) row.mode = 'reviewed'
  const r = phoneTrial(rows, 40)
  assert.equal(r.groups['automatic-cold-2'].p95Ms, 19000)
  assert.equal(r.groups['reviewed-cold-2'].p95Ms, 39000)
  delete rows[0].mode
  assert.throws(() => phoneTrial(rows, 40))
})
