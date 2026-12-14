import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, sizes } from '../lib/catalog.mjs'
import { colors, matchesVariant } from '../lib/shop-filters.mjs'

test('every garment belongs to a single bilingual color group', () => {
  for (const item of catalog) {
    const groups = Object.keys(colors).filter((tone) => matchesVariant(item, [tone]))
    assert.equal(groups.length, 1, item.id)
    assert.ok(colors[groups[0]].label.every(Boolean))
  }
})
test('colors combine as alternatives and intersect available size without changing stock', () => {
  for (const size of sizes) {
    for (const item of catalog) {
      const stocked = item.chart.some((row) => row.label === size && row.units > 0)
      assert.equal(matchesVariant(item, [], size), stocked)
      assert.equal(
        matchesVariant(item, ['red', 'green'], size),
        stocked && ['Poppy', 'Merlot', 'Sage', 'Olive'].includes(item.color),
      )
      assert.equal(matchesVariant(item, []), true)
    }
  }
  assert.equal(matchesVariant(catalog[0], [], 'missing'), false)
})
