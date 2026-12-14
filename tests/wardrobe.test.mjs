import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { byId, catalog } from '../lib/catalog.mjs'
import { makeQueue, progressOf, prefix, addOnForm } from '../lib/layers.mjs'
import {
  typeGarment,
  wardrobeTypes,
  addLine,
  replaceVariant,
  sampleSwatch,
  colorNote,
  validPair,
  validatePlan,
  outfitPlan,
} from '../lib/wardrobe.mjs'
import { handle } from '../lib/provider.mjs'
const run = crypto.randomUUID()
const owned = (kind, n = 1) =>
  typeGarment(
    {
      fingerprint: String(n),
      file: new Blob([fs.readFileSync('public/img/b3.jpg')], { type: 'image/jpeg' }),
    },
    kind,
  )
test('Every shop SKU pairs only compatible personal garments, including reversed input order', () => {
  for (const p of catalog) {
    for (const a of Object.keys(wardrobeTypes)) {
      const first = owned(a)
      assert.equal(validPair(p, [first]), first.category !== p.category)
      for (const b of Object.keys(wardrobeTypes)) {
        const second = owned(b, 2)
        const ok = validPair(p, [first, second])
        const categories = new Set([first.category, second.category, p.category])
        assert.equal(ok, categories.size === 3)
        if (!ok) continue
        const queue = makeQueue([p, second, first])
        const plan = outfitPlan(queue, 3, run)
        for (let i = 0; i < 3; i++) assert.equal(validatePlan(plan, byId, i, plan.steps[i]), true)
        assert.deepEqual(
          queue.map((x) => (typeof x === 'string' ? byId[x].category : x.category)),
          ['bottom', 'top', 'outer'],
        )
      }
    }
  }
  assert.equal(validPair(byId.t1, []), false)
  assert.equal(validPair(byId.t1, [owned('jeans'), owned('blazer'), owned('skirt')]), false)
})
test('A same-slot alternative uses only the chosen upload. A changed upload or category invalidates the appropriate prefix', () => {
  const old = owned('jeans'),
    next = owned('skirt', 2)
  const q = makeQueue([byId.t1, old]),
    x = makeQueue([byId.t1, next])
  const cache = { [prefix(q, 1)]: { file: true }, [prefix(q, 2)]: { file: true } }
  assert.equal(progressOf(x, cache).remaining, 2)
  assert.equal(progressOf(makeQueue([byId.t1, old, owned('jacket', 3)]), cache).remaining, 1)
  assert.equal(progressOf(makeQueue([byId.t1, owned('skirt')]), cache).remaining, 2)
})
test('Only the chosen SKU and size enter a cart line. Gloss and size advice are separate', () => {
  let cart = addLine([], 't1', 'M')
  cart = addLine(cart, 't1', 'M')
  cart = addLine(cart, 't1', 'L')
  assert.deepEqual(cart, [
    { sku: 't1', size: 'M', qty: 2 },
    { sku: 't1', size: 'L', qty: 1 },
  ])
})
test('Estimate central garment color and abstain on an empty background', () => {
  const data = new Uint8Array(64 * 64 * 4).fill(255)
  assert.equal(sampleSwatch(data, 64, 64), null)
  for (let y = 14; y < 48; y++)
    for (let x = 19; x < 44; x++) data.set([113, 25, 58, 255], (y * 64 + x) * 4)
  assert.equal(sampleSwatch(data, 64, 64), '#71193a')
  assert.equal(colorNote('#71193a', '#efefef'), 'contrast')
  assert.equal(colorNote('#71193a', null), 'unknown')
})
test('Decline two store items, invented keys, conflicting slots, oversize runs and jobs before the approved suffix', () => {
  const base = { run, limit: 1, steps: ['own:jeans', 't1'] }
  assert.equal(validatePlan(base, byId, 0, 'own:jeans'), false)
  assert.equal(validatePlan(base, byId, 1, 't1'), true)
  for (const steps of [
    ['b1', 't1'],
    ['t1', 'own:tee'],
    ['t1', 'own:fake'],
    ['own:shirt', 'own:cardigan'],
    ['own:skirt', 't1', 'own:jacket', 'own:blazer'],
  ])
    assert.equal(validatePlan({ ...base, steps }, byId, 1, steps[1]), false)
})
test('Server accepts only approved layer slots. Retry is free, different file in an occupied slot is rejected', async () => {
  const sqlite = new DatabaseSync(':memory:')
  for (const name of fs
    .readdirSync('drizzle')
    .filter((n) => n.endsWith('.sql'))
    .sort())
    sqlite.exec(fs.readFileSync('drizzle/' + name, 'utf8'))
  const DB = {
    prepare: (q) => ({
      bind: (...args) => ({
        run: async () => ({ meta: sqlite.prepare(q).run(...args) }),
        first: async (k) => {
          const row = sqlite.prepare(q).get(...args)
          return k ? row?.[k] : row
        },
      }),
    }),
  }
  const env = { DB, CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 5 }
  const person = new Blob([fs.readFileSync('public/img/b1.jpg')], { type: 'image/jpeg' })
  const x = owned('jeans')
  const look = outfitPlan(makeQueue([byId.t1, x]), 2, run)
  const calls = []
  let count = 0
  async function service(url, opts) {
    if (url.endsWith('/images')) return Response.json({ id: 'test' + ++count })
    calls.push(JSON.parse(opts.body))
    return Response.json({ id: 'job' + count })
  }
  async function request(item, declared) {
    const extra = typeof item !== 'string'
    return handle(
      new Request('https://demo.example/api/start', {
        method: 'POST',
        headers: {
          origin: 'https://demo.example',
          cookie: 'nep_sid=' + crypto.randomUUID().replace(/./g, 'e'),
          'x-item': extra ? 'wardrobe' : item,
          'x-nep': '1',
          'x-consent': 'adult-rights-review90',
          ...(declared ? { 'x-outfit': JSON.stringify(declared) } : {}),
        },
        body: extra ? addOnForm(person, item) : person,
      }),
      env,
      service,
    )
  }
  const first = { ...look, step: 0 },
    last = { ...look, step: 1 }
  assert.equal((await request(x)).status, 400)
  assert.equal((await request(x, first)).status, 200)
  assert.equal((await request(x, first)).status, 200)
  assert.equal((await request({ ...x, file: person }, first)).status, 409)
  assert.equal((await request('t2', last)).status, 400)
  assert.equal((await request('t1', { ...last, limit: 1 })).status, 409)
  assert.equal((await request('t1', last)).status, 200)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].garmentImageId, 'test2')
  assert.match(calls[1].garmentImageUrl, /t1.jpg$/)
  assert.equal(count, 3)
  sqlite.close()
})
test('Correcting an existing size changes the original line, preserves units and merges only within stock', () => {
  const first = { sku: 't1', size: 'XS', qty: 2 },
    other = { sku: 't1', size: 'M', qty: 1 }
  assert.deepEqual(replaceVariant([first], first, 'S', 9), [{ sku: 't1', size: 'S', qty: 2 }])
  assert.deepEqual(replaceVariant([first, other], first, 'M', 3), [{ sku: 't1', size: 'M', qty: 3 }])
  assert.deepEqual(replaceVariant([first, other], first, 'M', 2), [first, other])
  assert.deepEqual(replaceVariant([first], first, 'S', 0), [first])
})
