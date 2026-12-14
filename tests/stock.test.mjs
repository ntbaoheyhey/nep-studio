import { test } from 'node:test'
import assert from 'node:assert/strict'
import { availableUnits, approvedStock } from '../lib/stock.mjs'
import { catalog, byId, sizes } from '../lib/catalog.mjs'
import { prepareSnapshot } from '../scripts/stock-review.mjs'
import { advise, plan } from '../lib/engine.mjs'
test('Stock snapshot rejects unapproved listings, duplicates and missing sizes; publishes a complete reviewed change only', () => {
  const rows = catalog.flatMap((p) =>
    sizes.map((size) => ({ sku: p.id, size, approved: true, units: 9, privateData: 'omit' })),
  )
  const line = rows.find((r) => r.sku === 't1' && r.size === 'M')
  line.approved = false
  assert.throws(() => prepareSnapshot(rows), /Manual approval/)
  line.approved = true
  line.units = 0
  assert.throws(() => prepareSnapshot([...rows, line]), /Invalid/)
  assert.throws(() => prepareSnapshot(rows.slice(1)), /Incomplete/)
  const code = prepareSnapshot(rows)
  assert.ok(!code.includes('privateData'))
  const changes = JSON.parse(code.split(' = ')[1])
  assert.deepEqual(changes, [{ sku: 't1', size: 'M', units: 0, approved: true }])
  assert.equal(
    approvedStock(
      changes,
      catalog.map((p) => p.id),
      sizes,
    ).get('t1/M'),
    0,
  )
})
test('Unavailable sizes cannot be suggested or purchased and an owned garment has no stock dependency', () => {
  const p = byId.t5
  assert.equal(availableUnits(p, 'XS'), 0)
  const xs = p.chart[0],
    body = { chest: xs.chest[0], waist: xs.waist[0] }
  assert.equal(advise(p, body).unavailable, true)
  assert.equal(advise(p, body, true).row.label, 'XS')
  assert.equal(plan({ first: p.occasions[0], body, pins: [p.id] }).options.length, 0)
  assert.equal(availableUnits(byId.t2, 'M'), 2)
})
test('Inventory preserves large quantities, the individual cart still has a nine-unit ceiling', async () => {
  const { stockUnits } = await import('../lib/stock.mjs')
  const map = approvedStock([{ sku: 't1', size: 'L', units: 73, approved: true }], ['t1'], ['L'])
  const item = { chart: [{ label: 'L', units: map.get('t1/L') }] }
  assert.equal(stockUnits(item, 'L'), 73)
  assert.equal(availableUnits(item, 'L'), 9)
})
