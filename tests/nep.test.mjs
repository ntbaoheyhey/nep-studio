import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import { byId, catalog, occasions } from '../lib/catalog.mjs'
import {
  advise,
  parse,
  plan,
  oneChange,
  total,
  cost,
  points,
  layers,
  combinations,
} from '../lib/engine.mjs'
import { validProduct, parseRange, photoError, exposure } from '../lib/validate.mjs'
import { dimensions, handle, requestAPI } from '../lib/provider.mjs'
import { sequence, mockLayer, runLayer } from '../lib/try.mjs'
test('all stock conforms, every occasion has cross-label coverage', () => {
  for (let p of catalog) assert.deepEqual(validProduct(p, true), [])
  for (let key in occasions)
    for (let cat of ['top', 'bottom', 'outer']) {
      const products = catalog.filter((p) => p.occasions.includes(key) && p.category === cat)
      assert.ok(new Set(products.map((x) => x.brand)).size >= 2, key + cat)
    }
})
test('reject incomplete units and unsafe handoff', () => {
  for (let s of ['waist 70', '70', '80-78', '28-32', '100-100', '72 inches'])
    assert.equal(parseRange(s), null)
  assert.deepEqual(parseRange('66–73'), [66, 73])
  assert.ok(validProduct({ ...byId.b1, unit: 'inches', url: 'javascript:bad' }).includes('url'))
  assert.ok(
    validProduct({ ...byId.b1, chart: [{ label: 'M', waist: [70], length: 80 }] }, true).includes(
      'waist',
    ),
  )
})
test('garment and shopper preflight rules', () => {
  assert.ok(photoError('image/webp', 600, 800, 1000))
  assert.ok(photoError('image/jpeg', 4000001, 800, 1000))
  assert.ok(photoError('image/jpeg', 600, 1200, 1000, true))
  assert.equal(photoError('image/png', 27000, 850, 1500, true), '')
  assert.ok(exposure(new Uint8Array(16384)))
  for (let p of catalog)
    assert.equal(dimensions(fs.readFileSync('public' + p.image))[0], 'image/jpeg')
})
test('size missing, conflict, inclusive boundaries, cross-label difference and fit tie', () => {
  assert.deepEqual(advise(byId.t1, { waist: 70 }).missing, ['chest'])
  assert.equal(advise(byId.t1, { chest: 120, waist: 62 }).state, 'conflict')
  let a = { chest: 86, waist: 68, hips: 92, fit: 'slim' }
  assert.equal(advise(byId.t1, a).row.label, 'S')
  assert.equal(advise(byId.t1, { ...a, fit: 'relaxed' }).row.label, 'M')
  assert.equal(advise(byId.b1, { ...a, fit: 'relaxed' }).row.label, 'S')
})
test('EN and VI intent parity, no imaginary SKU', () => {
  let a = parse('Office then dinner under 1.5m, no skirts')
  assert.deepEqual(a, parse('Tôi muốn đi làm rồi ăn tối dưới 1,5 triệu không váy'))
  assert.equal(a.budget, 1500000)
  assert.deepEqual(parse('a weekend under 950k'), { first: 'weekend', second: '', budget: 950000 })
  assert.equal(parse('cuối tuần').first, 'weekend')
  assert.equal(parse('summer trip').weather, 'hot')
  assert.equal(parse('Give me some noncatalogued XYZ999').pins, undefined)
})
test('scoring rewards a single focal color, styling stays within constraints', () => {
  assert.ok(points(['b1', 't1'], 'work') > points(['b1', 't3'], 'work'))
  assert.deepEqual(plan({ pins: ['t1', 'b1'], first: 'work' }).options[0].a, ['b1', 't1'])
  assert.equal(plan({ pins: ['t1'], first: 'work', budget: 0 }).error, 'budget')
  assert.equal(plan({ pins: ['t1', 'b1'], owned: ['t1', 'b1'], budget: 0 }).min, 0)
  assert.equal(plan({ pins: ['t4'], first: 'work' }).error, 'pins')
  assert.equal(plan({ first: 'work', body: { chest: 220 } }).error, 'body')
})
test('one change is exact and cache prefixes count once', () => {
  assert.ok(!oneChange(['b1', 't1'], ['b1', 't1']))
  assert.ok(!oneChange(['b1', 't1'], ['b1', 't2', 'o1']))
  assert.equal(layers(['b1', 't1'], ['b1', 't1', 'o1']), 3)
  assert.equal(layers(['b1', 't1'], ['b1', 't2']), 3)
})
test('independent brute force oracle for all ordered occasion pairs and a greedy trap', () => {
  let trap = false
  for (let first in occasions)
    for (let second in occasions)
      if (first !== second) {
        const price = new Map(catalog.map((p) => [p.id, p.price]))
        const allowed = (k) => catalog.filter((p) => p.occasions.includes(k))
        let lowest = Infinity,
          loose = Infinity
        const list = (k) =>
          allowed(k)
            .filter((p) => p.category === 'top')
            .flatMap((t) =>
              allowed(k)
                .filter((p) => p.category === 'bottom')
                .flatMap((b) =>
                  [null, ...allowed(k).filter((p) => p.category === 'outer')].map((o) => [
                    b.id,
                    t.id,
                    o?.id,
                  ]),
                ),
            )
        let left = list(first),
          right = list(second)
        for (let a of left)
          for (let b of right) {
            let value = [...new Set([...a, ...b])].reduce((s, x) => s + (price.get(x) || 0), 0)
            loose = Math.min(loose, value)
            if (
              a[0] === b[0] &&
              ((a[1] !== b[1] && a[2] === b[2]) || (a[1] === b[1] && !!a[2] !== !!b[2]))
            )
              lowest = Math.min(lowest, value)
          }
        let p = plan({ first, second })
        assert.equal(p.min, lowest)
        assert.equal(p.baseline, loose)
        const pick = plan({ first }).options[0].a,
          greedy = plan({ first, second, pins: pick, layer: 'off' }).min
        if (!greedy || greedy > lowest) trap = true
        for (let o of p.options) {
          assert.ok(oneChange(o.a, o.b))
          assert.equal(total(o), o.spend)
        }
      }
  assert.ok(trap)
})
test('mock flow reuses prefix across branches and repeated previews', async () => {
  let cache = {},
    calls = []
  const provider = async (f, id) => {
    calls.push(id)
    return new Blob([f, id])
  }
  for (const ids of [
    ['b1', 't1'],
    ['b1', 't2'],
    ['b1', 't1'],
  ])
    await sequence(
      ids,
      new Blob(['photo']),
      cache,
      '',
      new AbortController().signal,
      () => {},
      provider,
    )
  assert.deepEqual(calls, ['b1', 't1', 't2'])
  Object.values(cache).forEach((item) => URL.revokeObjectURL(item.src))
})
test('polling respects retry delay and consumes returned bytes only', async () => {
  let calls = [],
    pauses = []
  let send = async (p) => {
    calls.push(p)
    return calls.length === 1
      ? Response.json({ key: 'id' })
      : calls.length === 2
        ? Response.json({ retry: 7 }, { status: 202 })
        : new Response('abc', { headers: { 'content-type': 'image/jpeg' } })
  }
  let b = await runLayer(
    new Blob(),
    'b1',
    '',
    new AbortController().signal,
    () => {},
    send,
    async (n) => pauses.push(n),
  )
  assert.deepEqual(calls, ['start', 'poll', 'poll'])
  assert.equal(pauses[1], 7000)
  assert.equal(b.size, 3)
})
function mockDB() {
  let db = new DatabaseSync(':memory:')
  for (const f of fs
    .readdirSync('drizzle')
    .filter((f) => f.endsWith('.sql'))
    .sort())
    db.exec(fs.readFileSync('drizzle/' + f, 'utf8'))
  return {
    prepare(q) {
      let sql = db.prepare(q)
      return {
        bind(...a) {
          return {
            first: async (k) => (k ? sql.get(...a)?.[k] : sql.get(...a)),
            run: async () => ({ meta: sql.run(...a) }),
          }
        },
      }
    },
  }
}
test('server gates, idempotency, pool separation, no charge simulation, session deletion', async () => {
  const env = {
    DB: mockDB(),
    CLOTHSY_API_KEY: 'fake',
    PUBLIC_LAYERS: 1,
    RESERVED_LAYERS: 1,
    JUDGE_CODE: 'judge',
  }
  const host = 'https://demo.example',
    fake = new Uint8Array(64)
  fake.set([255, 216, 255, 192, 0, 17, 8, 4, 0, 2, 128])
  let calls = []
  const send = async (url, opts) => {
    calls.push(url)
    if (url.endsWith('/images')) return Response.json({ id: 'im' })
    assert.ok(opts.headers['Idempotency-Key'])
    assert.ok(JSON.parse(opts.body).consent)
    return Response.json({ id: 'job' })
  }
  const request = (sku = 't1', yes = true, extra = {}, part = 'start') =>
    handle(
      new Request(host + '/api/' + part, {
        method: 'POST',
        body: fake,
        headers: {
          origin: host,
          cookie: 'nep_sid=' + 'a'.repeat(36),
          'x-nep': '1',
          'x-item': sku,
          'x-consent': yes ? 'adult-rights-review90' : '',
          ...extra,
        },
      }),
      env,
      send,
    )
  assert.equal((await request('t1', false)).status, 403)
  assert.equal(calls.length, 0)
  let res = await request(),
    { key } = await res.json()
  assert.ok(key)
  await request()
  assert.equal(calls.length, 2)
  assert.equal((await request('t2')).status, 402)
  assert.equal((await request('t2', true, { 'x-judge': 'judge' })).status, 200)
  await request('t1', true, {}, 'erase')
  assert.equal((await request('t1', true, { 'x-job': key }, 'poll')).status, 404)
})
test('Clothsy backoff preserves retry-after', async () => {
  await assert.rejects(
    requestAPI('test', '/tryons', {}, async () =>
      Response.json({ code: 'RATE_LIMITED' }, { status: 429, headers: { 'Retry-After': '8' } }),
    ),
    (e) => e.retry === 8,
  )
})
test('Vietnamese currency, weather and pronouns keep their meanings', () => {
  assert.equal(parse('Tôi muốn mặc gì đi làm dưới 1.500.000đ').budget, 1500000)
  assert.deepEqual(parse('Tôi cần áo đi làm'), { first: 'work', second: '' })
  assert.equal(parse('Tôi cần quần, không muốn mặc váy').onlyPants, true)
})
test('full start queue never sends a try-on', async () => {
  const env = { DB: mockDB(), CLOTHSY_API_KEY: 'test', PUBLIC_LAYERS: 20 }
  const now = Date.now(),
    host = 'https://demo.example'
  for (let i = 0; i < 12; i++)
    await env.DB.prepare('INSERT INTO usage_tick VALUES (?,?)').bind('starts', now).run()
  let count = 0
  const file = fs.readFileSync('public/img/b1.jpg')
  const res = await handle(
    new Request(host + '/api/start', {
      method: 'POST',
      body: file,
      headers: {
        origin: host,
        cookie: 'nep_sid=' + 'b'.repeat(36),
        'x-nep': '1',
        'x-item': 'b1',
        'x-consent': 'adult-rights-review90',
      },
    }),
    env,
    async (url) => {
      if (url.endsWith('/tryons')) count++
      return Response.json({ id: 'uploaded' })
    },
  )
  assert.equal(res.status, 202)
  assert.equal(count, 0)
})
test('Mode reports session room independently of the public allowance and preserves it after erasure', async () => {
  const DB = mockDB(),
    env = { DB, CLOTHSY_API_KEY: 'fake', PUBLIC_LAYERS: 8, RESERVED_LAYERS: 2 }
  const sid = 'a'.repeat(36)
  for (let i = 0; i < 6; i++)
    await DB.prepare('INSERT INTO jobs (key,sid,pool,started) VALUES(?,?,?,?)')
      .bind(String(i), sid, i === 0 ? 'judges' : 'public', Date.now())
      .run()
  const mode = async (id) =>
    (
      await handle(
        new Request('https://demo.example/api/mode', { headers: { cookie: 'nep_sid=' + id } }),
        env,
      )
    ).json()
  const a = await mode(sid),
    b = await mode('b'.repeat(36))
  assert.equal(a.available, 3)
  assert.equal(a.sessionRemaining, 0)
  assert.equal(b.sessionRemaining, 6)
  await handle(
    new Request('https://demo.example/api/erase', {
      method: 'POST',
      headers: { cookie: 'nep_sid=' + sid, origin: 'https://demo.example', 'x-nep': '1' },
    }),
    env,
  )
  assert.equal((await mode(sid)).sessionRemaining, 0)
})
