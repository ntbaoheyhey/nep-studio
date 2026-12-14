import { test } from 'node:test'
import assert from 'node:assert/strict'
import { excluding, paths, previewReport } from '../lib/choice.mjs'
import { plan, oneChange, unique } from '../lib/engine.mjs'
import { catalog, byId, occasions, featured } from '../lib/catalog.mjs'
const q = { first: 'work', second: 'dinner' }
test('deleting any one SKU has the same minimum as independent inventory deletion, over all ordered pairs', () => {
  for (const first in occasions)
    for (const second in occasions)
      if (first !== second) {
        const opts = { first, second }
        const result = plan(opts)
        for (const omit of catalog) {
          const valid = catalog.filter((p) => p.id !== omit.id)
          const fits = (oc) => {
            const group = (c) =>
              valid.filter((p) => p.category === c && p.occasions.includes(oc)).map((p) => p.id)
            return group('bottom').flatMap((b) =>
              group('top').flatMap((t) =>
                [null, ...group('outer')].map((o) => [b, t, o].filter(Boolean)),
              ),
            )
          }
          const left = fits(first),
            right = fits(second)
          let best = Infinity,
            repeat = Infinity,
            distinct = Infinity,
            repeatCount = 0
          for (const a of left)
            for (const b of right) {
              const cost = Array.from(new Set([...a, ...b])).reduce((s, id) => s + byId[id].price, 0)
              if (a.join('/') === b.join('/')) {
                if (cost < repeat) {
                  repeatCount = 1
                  repeat = cost
                } else if (cost === repeat) repeatCount++
              } else distinct = Math.min(cost, distinct)
              if (
                a[0] === b[0] &&
                ((a[1] !== b[1] && a[2] === b[2]) || (a[1] === b[1] && !!a[2] !== !!b[2]))
              )
                best = Math.min(best, cost)
            }
          const trial = plan({ ...opts, exclude: [omit.id] })
          assert.equal(trial.min ?? Infinity, best)
          assert.equal(trial.choices?.repeat?.spend ?? Infinity, repeat)
          assert.equal(trial.choices?.repeat?.ties ?? 0, repeatCount)
          assert.equal(trial.choices?.distinct?.spend ?? Infinity, distinct)
          if (unique(result.options[0].a, result.options[0].b).includes(omit.id))
            assert.equal(excluding(result.options[0], opts, omit.id).best?.spend ?? Infinity, best)
        }
      }
})
test('exclusion preserves hard pins, previous exclusions and zero balances', () => {
  assert.equal(excluding(featured, { ...q, pins: ['t1'] }, 't1').error, 'locked')
  const x = excluding(featured, { ...q, exclude: ['t3'] }, 'b1')
  assert.deepEqual(x.next.exclude, ['t3', 'b1'])
  assert.ok(![...x.best.a, ...x.best.b].some((id) => x.next.exclude.includes(id)))
  assert.equal(excluding(featured, { ...q, budget: 1 }, 'b1').error, 'budget')
  const owned = catalog.map((p) => p.id)
  const r = plan({ ...q, owned, budget: 0 })
  assert.equal(r.min, 0)
  assert.equal(r.choices.repeat.spend, 0)
  assert.ok(r.choices.repeat.ties > 1)
})
test('budget can afford a repeat without affording a change, never relax by default', () => {
  const x = plan({ ...q, budget: 900000 })
  assert.equal(x.error, 'budget')
  assert.equal(x.choices.repeat.spend, 870000)
  const y = plan({ ...q, budget: 900000, repeat: true })
  assert.equal(y.min, 870000)
  assert.deepEqual(y.options[0].a, y.options[0].b)
  assert.ok(!oneChange(y.options[0].a, y.options[0].b))
})
test('count unique cached prefixes, drop private fields from local timing receipt', () => {
  assert.equal(paths(featured).length, 3)
  const cache = {
    b1: { src: 'private', file: new Blob(), assessment: 'problem', ms: 6000, session: 'local' },
  }
  const receipt = previewReport(featured.a, cache)
  assert.deepEqual(receipt.layers, [{ sku: 'b1', ms: 6000, assessment: 'problem' }])
  assert.doesNotMatch(JSON.stringify(receipt), /private|session|blob:/)
  const x = excluding(featured, { ...q, pins: ['b1'] }, 'o1', cache)
  assert.equal(x.kept, 1)
})
test('A quality receipt strips personal and accessory hashes, free text and unknown ratings', () => {
  const privateKey = 'my_jeans_abcdef'
  const extra = 'bag_xyz123'
  const data = previewReport([privateKey, 't1', extra], {
    [privateKey]: { ms: 20, ratings: { identity: 'pass', notes: 'private', color: 'anything' } },
    [privateKey + '-t1']: { ms: 30, ratings: { previous: 'issue' } },
    [privateKey + '-t1-' + extra]: { ms: 40 },
  })
  assert.deepEqual(
    data.layers.map((x) => x.sku),
    ['personal', 't1', 'accessory'],
  )
  assert.equal(data.layers[1].ratings.previous, 'issue')
  assert.equal(data.layers[0].ratings.color, 'unrated')
  assert.doesNotMatch(JSON.stringify(data), /abcdef|xyz123|notes|private|anything/)
})
