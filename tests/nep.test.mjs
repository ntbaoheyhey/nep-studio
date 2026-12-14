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
function queueLab(capacity = 3) {
  const DB = mockDB(),
    env = { DB, CLOTHSY_API_KEY: 'fixture', PUBLIC_LAYERS: capacity },
    origin = 'https://demo.example'
  const image = fs.readFileSync('public/img/b1.jpg')
  const trace = []
  const send = async (url) => {
    if (url.endsWith('/images')) return Response.json({ id: 'upload' })
    if (url.endsWith('/tryons')) {
      trace.push('create')
      return Response.json({ id: 'accepted' })
    }
    if (url.endsWith('/accepted')) {
      trace.push('check')
      return Response.json({ status: 'success', resultUrl: origin + '/asset' })
    }
    return new Response(image, { headers: { 'Content-Type': 'image/jpeg' } })
  }
  const request = (id, api, chain, sku = 'b1') =>
    handle(
      new Request(origin + '/api/' + api, {
        method: api === 'mode' ? 'GET' : 'POST',
        body: api === 'start' ? image : null,
        headers: {
          'x-item': sku,
          origin,
          cookie: 'nep_sid=' + id.repeat(36),
          'x-nep': '1',
          'x-consent': 'adult-rights-review90',
          ...(chain ? { 'x-chain': JSON.stringify(chain) } : {}),
        },
      }),
      env,
      send,
    )
  return { request, DB, trace }
}
test('Two concurrent three-layer outfits admit one entire run before any upload, with no legacy bypass', async () => {
  const { request, trace } = queueLab()
  const plan = { run: crypto.randomUUID(), count: 3, index: 0 }
  const ids = ['a', 'b']
  const attempts = await Promise.all(ids.map((id) => request(id, 'start', plan)))
  assert.deepEqual(attempts.map((x) => x.status).sort(), [200, 402])
  const winner = ids[attempts.findIndex((x) => x.ok)],
    other = ids.find((id) => id !== winner)
  assert.deepEqual(trace, ['create'])
  assert.equal((await (await request(other, 'mode')).json()).available, 0)
  assert.equal((await request(other, 'start')).status, 402)
  assert.equal((await request(other, 'release', plan)).status, 200)
  for (const [index, sku] of [
    [1, 't1'],
    [2, 'o1'],
  ])
    assert.equal((await request(winner, 'start', { ...plan, index }, sku)).status, 200)
  assert.deepEqual(trace, ['create', 'create', 'create'])
  assert.equal((await request(winner, 'start', { ...plan, index: 2 }, 'o1')).status, 200)
  assert.equal((await request(winner, 'start', { ...plan, index: 2 }, 'o2')).status, 409)
  assert.equal(trace.length, 3)
})
test('Refuse a too-large plan before spending, release unused places on pause, expire abandoned holds', async () => {
  const { DB, request, trace } = queueLab()
  const plan = { run: crypto.randomUUID(), count: 3, index: 0 }
  assert.equal((await request('a', 'start', { ...plan, count: 4 })).status, 402)
  assert.equal(trace.length, 0)
  await request('a', 'start', plan)
  await request('a', 'release', plan)
  assert.equal((await (await request('a', 'mode')).json()).available, 2)
  const next = { run: crypto.randomUUID(), index: 0, count: 2 }
  assert.equal((await request('b', 'start', next)).status, 200)
  await DB.prepare("UPDATE jobs SET started=? WHERE state='held'")
    .bind(Date.now() - 31 * 60000)
    .run()
  assert.equal((await (await request('a', 'mode')).json()).available, 1)
  assert.equal((await request('c', 'start')).status, 200)
})
test('Lost final start acknowledgment is recoverable by session and immutable queue position with no quota left', async () => {
  const { request, trace } = queueLab(2)
  const plan = { run: crypto.randomUUID(), count: 2, index: 0 }
  await request('a', 'start', plan)
  const next = { ...plan, index: 1 }
  await request('a', 'start', next, 't1')
  assert.equal((await (await request('a', 'mode')).json()).available, 0)
  assert.equal((await request('b', 'poll', next)).status, 404)
  const result = await request('a', 'poll', next)
  assert.equal(result.headers.get('content-type'), 'image/jpeg')
  assert.deepEqual(trace, ['create', 'create', 'check'])
  await request('a', 'erase')
  assert.equal((await request('a', 'poll', next)).status, 404)
})
test('Bilingual no-blazer intent wins over positive mentions and carries through both occasions', () => {
  for (const input of [
    'Office then dinner, no blazer',
    'Work then dinner without a blazer',
    'Office then dinner, avoid blazers',
    'Đi làm rồi ăn tối, không mặc blazer',
    'Đi làm rồi ăn tối không áo khoác',
    'Công sở đến hẹn tối, không muốn mặc áo blazer',
  ]) {
    const query = parse(input)
    assert.equal(query.layer, 'off', input)
    const results = plan(query).options
    assert.ok(results.length > 0, input)
    assert.ok(results.every((x) => x.a.length === 2 && x.b.length === 2))
  }
  assert.equal(parse('Office with a blazer').layer, 'on')
})
test('A blazer requested only for dinner is never put on in the office', () => {
  for (const message of [
    'Office then dinner, blazer only for dinner',
    'Work then dinner with a blazer',
    'Đi làm rồi ăn tối, chỉ mặc blazer khi ăn tối',
    'Công sở rồi hẹn tối, áo khoác chỉ cho hẹn tối',
  ]) {
    const q = parse(message)
    assert.equal(q.layer, 'off', message)
    assert.equal(q.nextLayer, 'on', message)
    const opts = plan(q).options
    assert.ok(opts.length, message)
    for (const o of opts) {
      assert.equal(o.a.length, 2)
      assert.equal(o.b.length, 3)
      if (q.blazerOnly) assert.match(byId[o.b[2]].en, /blazer/i)
    }
  }
})
test('Confirmed provider failure returns public and session capacity, uncertain start stays reserved', async () => {
  const origin = 'https://demo.example',
    sid = '7'.repeat(36)
  for (const fail of ['poll', 'invalid', 'unknown']) {
    const env = { DB: mockDB(), CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 1 }
    const api = (op, job) =>
      handle(
        new Request(origin + '/api/' + op, {
          method: op === 'mode' ? 'GET' : 'POST',
          headers: {
            origin,
            cookie: 'nep_sid=' + sid,
            'x-nep': '1',
            'x-consent': 'adult-rights-review90',
            'x-item': 'b1',
            'x-job': job || '',
          },
          body: op === 'start' ? fs.readFileSync('public/img/b1.jpg') : null,
        }),
        env,
        async (url) => {
          if (url.endsWith('/images')) return Response.json({ id: 'garment' })
          if (fail === 'unknown') throw Error('network')
          if (fail === 'invalid') return Response.json({ code: 'IMAGE_REJECTED' }, { status: 422 })
          return Response.json(url.endsWith('/tryons') ? { id: 'job' } : { status: 'failed' })
        },
      )
    const created = await api('start')
    const { key } = await created.json()
    if (key) assert.equal((await api('poll', key)).status, 422)
    const mode = await (await api('mode')).json()
    assert.equal(mode.available, fail === 'unknown' ? 0 : 1)
    assert.equal(mode.sessionRemaining, fail === 'unknown' ? 5 : 6)
  }
})
test('Unknown create, then upload 422: the only public slot remains reserved through retries and erase', async () => {
  const origin = 'https://demo.example',
    sid = '8'.repeat(36)
  const env = { DB: mockDB(), CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 1 }
  let creates = 0,
    uploads = 0
  const api = (op, sku = 'b1') =>
    handle(
      new Request(origin + '/api/' + op, {
        method: op === 'mode' ? 'GET' : 'POST',
        headers: {
          origin,
          cookie: 'nep_sid=' + sid,
          'x-nep': '1',
          'x-consent': 'adult-rights-review90',
          'x-item': sku,
        },
        body: op === 'start' ? fs.readFileSync('public/img/b1.jpg') : null,
      }),
      env,
      async (url) => {
        if (url.endsWith('/images')) {
          uploads++
          return uploads === 1
            ? Response.json({ id: 'first' })
            : Response.json({ code: 'IMAGE_REJECTED' }, { status: 422 })
        }
        creates++
        throw Error('uncertain create')
      },
    )
  assert.equal((await api('start')).status, 503)
  // Simulate an older row that predates replay support. A new upload would reject.
  await env.DB.prepare("UPDATE jobs SET upstream=NULL WHERE state='uncertain'").bind().run()
  for (let i = 0; i < 2; i++) {
    assert.equal((await (await api('start')).json()).code, 'BILLING_UNKNOWN')
    assert.equal((await (await api('mode')).json()).available, 0)
    assert.equal((await api('start', 't1')).status, 402)
  }
  assert.equal(creates, 1)
  await api('erase')
  assert.equal((await (await api('mode')).json()).available, 0)
})
test('Exact negative product names in either language stay out of both finished looks', () => {
  for (const query of [
    'Dinner, no poplin shirt',
    'Office then dinner, avoid the poplin shirt',
    'Hẹn tối, không mặc sơ mi poplin',
    'Đi làm rồi ăn tối, bỏ qua sơ mi poplin',
  ]) {
    const q = parse(query)
    assert.deepEqual(q.exclude, ['t2'], query)
    const results = plan(q).options
    assert.ok(results.length)
    assert.ok(results.every((x) => ![...x.a, ...x.b].includes('t2')))
  }
  for (const query of [
    'No blazer for office, then dinner with a blazer',
    'Đi làm không mặc blazer rồi ăn tối mặc blazer',
  ]) {
    const q = parse(query)
    assert.equal(q.layer, 'off')
    assert.equal(q.nextLayer, 'on')
  }
  const followUp = parse('Blazer only for dinner', { first: 'work', second: 'dinner' })
  assert.equal(followUp.first, 'work')
  assert.equal(followUp.nextLayer, 'on')
})
test('An abandoned upload 503 expires before any create and a dispatched uncertain job never expires as unused', async () => {
  const DB = mockDB(),
    env = { DB, CLOTHSY_API_KEY: 'fixture', PUBLIC_LAYERS: 1 }
  const origin = 'https://demo.example'
  let preflight = true
  const send = async (url) => {
    if (url.endsWith('/images'))
      return preflight
        ? Response.json({ code: 'UNAVAILABLE' }, { status: 503 })
        : Response.json({ id: 'file' })
    throw Error('unknown creation status')
  }
  const call = (path, run) =>
    handle(
      new Request(origin + '/api/' + path, {
        method: path === 'mode' ? 'GET' : 'POST',
        body: path === 'start' ? fs.readFileSync('public/img/b1.jpg') : null,
        headers: {
          origin,
          cookie: 'nep_sid=' + 'c'.repeat(36),
          'x-nep': '1',
          'x-item': 'b1',
          'x-consent': 'adult-rights-review90',
          ...(run ? { 'x-chain': JSON.stringify({ run, count: 1, index: 0 }) } : {}),
        },
      }),
      env,
      send,
    )
  const count = async () => (await (await call('mode')).json()).available
  const age = () =>
    DB.prepare('UPDATE jobs SET started=?,last_poll=0')
      .bind(Date.now() - 181000)
      .run()
  const first = crypto.randomUUID()
  assert.equal((await call('start', first)).status, 202)
  assert.equal(await count(), 0)
  await age()
  assert.equal(await count(), 1)
  const next = crypto.randomUUID()
  assert.equal((await call('start', next)).status, 202)
  await call('release', next)
  assert.equal(await count(), 1)
  preflight = false
  const sent = crypto.randomUUID()
  assert.equal((await call('start', sent)).status, 503)
  await call('release', sent)
  await age()
  assert.equal(await count(), 0)
  assert.equal((await call('start', crypto.randomUUID())).status, 402)
})
test('Shorthand currency and negated skirt phrases survive bilingual planning', () => {
  for (const [phrase, amount] of [
    ['1tr5', 1500000],
    ['1tr250', 1250000],
    ['1 triệu 5', 1500000],
    ['1.500.000đ', 1500000],
  ])
    assert.equal(parse('Ăn tối dưới ' + phrase).budget, amount)
  for (const phrase of [
    "Dinner, I don't wear skirts",
    'Office, I don’t like skirts',
    'Đi làm rồi ăn tối, không mặc chân váy',
  ]) {
    const query = parse(phrase)
    assert.equal(query.onlyPants, true)
    const results = plan(query).options
    assert.ok(results.length)
    assert.ok(
      results.every((row) => ![...row.a, ...row.b].some((id) => byId[id].en.includes('skirt'))),
    )
  }
})
test('Idempotent replay uses byte-identical create body and one upload after the upstream acknowledgement disappears', async () => {
  const origin = 'https://demo.example',
    env = { DB: mockDB(), CLOTHSY_API_KEY: 'stub', PUBLIC_LAYERS: 1 }
  const headers = {
    origin,
    cookie: 'nep_sid=' + 'e'.repeat(36),
    'x-nep': '1',
    'x-consent': 'adult-rights-review90',
    'x-item': 'b1',
    'x-chain': JSON.stringify({ run: crypto.randomUUID(), count: 1, index: 0 }),
  }
  let uploads = 0
  const attempts = [],
    charged = new Set()
  const call = () =>
    handle(
      new Request(origin + '/api/start', {
        method: 'POST',
        headers,
        body: fs.readFileSync('public/img/b1.jpg'),
      }),
      env,
      async (url, init) => {
        if (url.endsWith('/images')) return Response.json({ id: 'upload-' + ++uploads })
        const key = init.headers['Idempotency-Key']
        attempts.push([key, init.body])
        charged.add(key)
        if (attempts.length === 1) throw Error('responded but response lost')
        return Response.json({ id: 'existing-job' })
      },
    )
  assert.equal((await call()).status, 503)
  assert.equal((await call()).status, 200)
  assert.equal(uploads, 1)
  assert.equal(attempts.length, 2)
  assert.deepEqual(attempts[0], attempts[1])
  assert.equal(charged.size, 1)
  const job = await env.DB.prepare("SELECT upstream FROM jobs WHERE state='pending'")
    .bind()
    .first('upstream')
  assert.equal(job, 'existing-job')
})
test('English do-not-include and Vietnamese named exclusions are applied before product pins', () => {
  for (const msg of [
    'Dinner, do not include the poplin shirt',
    'Office then dinner, never wear the poplin shirt',
    'Đi làm rồi ăn tối, không chọn sơ mi poplin',
  ]) {
    const f = parse(msg)
    assert.deepEqual(f.exclude, ['t2'])
    assert.ok(!f.pins?.includes('t2'))
    const choices = plan(f).options
    assert.ok(choices.length > 0)
    assert.ok(choices.every((x) => ![...x.a, ...x.b].includes('t2')))
  }
})
test('Reusing identical photo and garment after erase has a distinct key without resetting allowance', async () => {
  const env = { DB: mockDB(), CLOTHSY_API_KEY: 'test', PUBLIC_LAYERS: 2 }
  const origin = 'https://demo.example',
    keys = []
  let generation = ''
  const request = (op) =>
    handle(
      new Request(origin + '/api/' + op, {
        method: op === 'mode' ? 'GET' : 'POST',
        body: op === 'start' ? fs.readFileSync('public/img/b1.jpg') : null,
        headers: {
          cookie: 'nep_sid=' + '1'.repeat(36),
          origin,
          'x-nep': '1',
          'x-generation': generation,
          'x-item': 't1',
          'x-consent': 'adult-rights-review90',
        },
      }),
      env,
      async (url, opts) => {
        if (url.endsWith('/tryons')) keys.push(opts.headers['Idempotency-Key'])
        return Response.json({ id: 'fixture' + keys.length })
      },
    )
  const first = await (await request('start')).json()
  assert.equal((await (await request('start')).json()).key, first.key)
  await request('erase')
  assert.equal((await request('start')).status, 409)
  generation = (await (await request('mode')).json()).generation
  const second = await (await request('start')).json()
  assert.ok(second.key && second.key !== first.key)
  assert.equal((await (await request('start')).json()).key, second.key)
  assert.equal(new Set(keys).size, 2)
  const mode = await (await request('mode')).json()
  assert.equal(mode.available, 0)
  assert.equal(mode.sessionRemaining, 4)
})
test('Coordinated exclusions are applied across looks and cannot activate the excluded blazer', () => {
  for (const msg of [
    'Dinner, exclude the poplin shirt and ribbed knit tank',
    'Đi làm rồi ăn tối, không chọn sơ mi poplin và áo dệt gân sát nách',
    'Office then dinner, do not include the poplin shirt or the ribbed knit tank',
  ]) {
    const f = parse(msg)
    assert.deepEqual([...f.exclude].sort(), ['t1', 't2'])
    assert.ok(!f.pins?.length)
    const choices = plan(f).options
    assert.ok(choices.length)
    assert.ok(choices.every((x) => ![...x.a, ...x.b].some((id) => f.exclude.includes(id))))
  }
  assert.equal(parse('Dinner, exclude the evening blazer').layer, undefined)
  const f = parse('Dinner, exclude the poplin shirt but include the ribbed knit tank')
  assert.deepEqual(f.pins, ['t1'])
  assert.deepEqual(f.exclude, ['t2'])
})
test('Recovery after all acknowledgements are lost requires confirmation and uses one upload and one provider identity', async () => {
  const origin = 'https://demo.example',
    env = { DB: mockDB(), CLOTHSY_API_KEY: 'fixture', PUBLIC_LAYERS: 1 }
  const chain = { run: crypto.randomUUID(), index: 0, count: 1 }
  let reachable = false,
    uploads = 0
  const receipts = new Set(),
    payloads = new Set()
  const req = async (api, consent = false, session = 'd') =>
    handle(
      new Request(origin + '/api/' + api, {
        method: 'POST',
        headers: {
          origin,
          cookie: 'nep_sid=' + session.repeat(36),
          'x-nep': '1',
          'x-item': 't1',
          'x-chain': JSON.stringify(chain),
          ...(consent ? { 'x-consent': 'adult-rights-review90', 'x-replay': 'same-request' } : {}),
        },
        body: api === 'start' ? fs.readFileSync('public/img/b1.jpg') : null,
      }),
      env,
      async (url, init) => {
        if (url.endsWith('/images')) return Response.json({ id: 'asset-' + ++uploads })
        if (url.endsWith('/tryons')) {
          receipts.add(init.headers['Idempotency-Key'])
          payloads.add(init.body)
          if (!reachable) throw Error('lost response')
          return Response.json({ id: 'same-job' })
        }
        if (url.endsWith('/same-job'))
          return Response.json({ status: 'success', resultUrl: origin + '/final' })
        return new Response('unchanged result', { headers: { 'content-type': 'image/jpeg' } })
      },
    )
  for (let i = 0; i < 4; i++) assert.equal((await req('start', true)).status, 503)
  reachable = true
  assert.equal((await (await req('poll')).json()).code, 'BILLING_UNKNOWN')
  assert.equal((await req('reconcile')).status, 403)
  assert.equal((await req('reconcile', true, 'e')).status, 404)
  assert.equal((await req('reconcile', true)).status, 200)
  assert.equal((await req('reconcile', true)).status, 200)
  assert.equal(await (await req('poll')).text(), 'unchanged result')
  assert.deepEqual([uploads, payloads.size, receipts.size], [1, 1, 1])
  await req('erase')
  assert.equal((await req('reconcile', true)).status, 404)
})
test('An exact evening SKU binds to the requested second look; negative category lists exclude named products', () => {
  for (const msg of [
    'Office then dinner, Evening blazer only for dinner',
    'Đi làm rồi ăn tối, blazer đen chỉ cho hẹn tối',
  ]) {
    const q = parse(msg)
    assert.deepEqual(q.nextPins, ['o4'])
    const choices = plan(q).options
    assert.ok(choices.length && choices.every((o) => o.b[2] === 'o4' && o.a.length === 2))
  }
  for (const msg of ['Dinner, no skirts or the poplin shirt', 'Ăn tối, không váy và sơ mi poplin']) {
    const q = parse(msg)
    assert.deepEqual(q.exclude, ['t2'])
    assert.ok(q.onlyPants)
    const choices = plan(q).options
    assert.ok(
      choices.length &&
        choices.every((o) => !o.a.includes('t2') && !byId[o.a[0]].en.includes('skirt')),
    )
  }
})
test('Preserve second look pins across first-side swaps and first look pins across second-side swaps', async () => {
  const { editPlan } = await import('../lib/engine.mjs')
  for (const phrase of [
    'Office to dinner, add the Evening blazer for dinner',
    'Office then dinner, wear the black Evening blazer at dinner',
    'Đi làm đến hẹn tối, thêm blazer đen cho hẹn tối',
  ]) {
    const q = parse(phrase)
    assert.deepEqual(q.nextPins, ['o4'], phrase)
    const changed = editPlan(q, { side: 'a', swap: 'top', pins: ['b2', 't2'], pick: 't2' })
    assert.equal(changed.layer, 'off')
    assert.deepEqual(changed.nextPins, ['o4'])
    const first = plan(changed).options
    assert.ok(first.length && first.every((o) => o.a.includes('t2') && !o.a[2] && o.b[2] === 'o4'))
    const second = editPlan(changed, {
      side: 'b',
      swap: 'outer',
      pins: ['b2', 't2', 'o1'],
      pick: 'o1',
    })
    assert.deepEqual(second.pins, ['b2', 't2'])
    assert.equal(second.layer, 'off')
    assert.ok(plan(second).options.every((o) => o.a.includes('t2') && o.b[2] === 'o1'))
    assert.ok(plan(second).options.length)
  }
})
test('Colour modifiers in grouped prohibitions do not promote the forbidden item', () => {
  for (const msg of [
    'Dinner, no skirts or the blue Poplin shirt',
    'Office to dinner, no skirts and the light blue Poplin shirt',
    'Ăn tối, không váy hoặc sơ mi poplin màu xanh',
  ]) {
    const q = parse(msg)
    assert.deepEqual(q.exclude, ['t2'])
    assert.ok(!q.pins?.includes('t2'))
    const choices = plan(q).options
    assert.ok(choices.length && choices.every((o) => ![...o.a, ...o.b].includes('t2')))
  }
})
test('Every catalogue SKU can be declined by either exact name, including coordinated prohibitions', () => {
  for (const p of catalog) {
    for (const msg of [
      'Dinner, no ' + p.en,
      'Office then dinner, no skirts or the sky-blue ' + p.en,
      'Đi làm rồi ăn tối, không mặc chân váy hoặc ' + p.vi,
      'Đi chơi, bỏ qua ' + p.vi,
    ]) {
      const q = parse(msg)
      assert.ok(q.exclude?.includes(p.id), msg)
      assert.ok(![...(q.pins || []), ...(q.nextPins || [])].includes(p.id), msg)
      const options = plan(q).options
      assert.ok(options.length, msg)
      assert.ok(
        options.every((r) => ![...r.a, ...r.b].includes(p.id)),
        msg,
      )
    }
  }
})
test('Consecutive instructions amend one category and preserve both occasions, budget and exclusions', async () => {
  const { amendPlan } = await import('../lib/engine.mjs')
  for (const [first, second, third] of [
    [
      'Office with Poplin shirt and Tailored trousers then dinner with the One shoulder top under 2m',
      'Add Wrap blouse for dinner',
      'No skirts or jackets',
    ],
    [
      'Đi làm mặc sơ mi poplin và quần âu ống đứng rồi ăn tối mặc áo lệch vai dưới 2 triệu',
      'Thêm áo đắp chéo cho hẹn tối',
      'Không mặc chân váy hoặc áo khoác',
    ],
  ]) {
    const q = parse(first)
    assert.deepEqual(q.pins, ['t2', 'b4'])
    assert.deepEqual(q.nextPins, ['t4'])
    const m = amendPlan(q, parse(second, q))
    assert.deepEqual(m.nextPins, ['t6'])
    assert.equal(m.budget, 2000000)
    const r = amendPlan(m, parse(third, m))
    assert.deepEqual(r.pins, ['t2', 'b4'])
    assert.equal(r.onlyPants, true)
    assert.equal(r.layer, 'off')
    assert.equal(r.nextLayer, 'off')
    const options = plan(r).options
    assert.ok(options.length)
    assert.ok(options.every((x) => x.key === 'b4-t2|b4-t6'))
    const single = amendPlan(r, parse('Weekend', r))
    assert.equal(single.second, '')
    assert.deepEqual(single.nextPins, [])
  }
})
test('A named garment follows the requested occasion regardless of the order of the two dates', () => {
  for (const msg of [
    'Dinner with the One-shoulder top, office with Poplin shirt',
    'Hẹn tối mặc áo lệch vai, đi làm mặc sơ mi poplin',
  ]) {
    const opts = plan(parse(msg)).options
    assert.ok(opts.length && opts.every((x) => x.a[1] === 't4' && x.b[1] === 't2'))
  }
  assert.deepEqual(parse('Đi làm rồi ăn tối, không mặc chân váy hoặc áo sơ mi poplin').exclude, [
    't2',
  ])
  assert.equal(parse('Celebration').first, 'event')
  assert.equal(parse('Cuối tuần rồi dự tiệc').second, 'event')
})
test('Bound follow-ups cannot crash on a single date, including multiple garments and outerwear', async () => {
  const { amendPlan } = await import('../lib/engine.mjs')
  const context = { first: 'work', second: 'dinner' }
  for (const message of [
    'Add Poplin shirt for dinner and a jacket',
    'Sơ mi poplin cho hẹn tối và áo khoác',
  ]) {
    const q = amendPlan(context, parse(message, context))
    const opts = plan(q).options
    assert.ok(opts.length, message)
    assert.ok(
      opts.every((x) => x.a.length === 2 && x.b[1] === 't2' && x.b.length === 3),
      message,
    )
  }
  const impossible = amendPlan(context, parse('Add Wrap blouse for dinner and a jacket', context))
  assert.equal(plan(impossible).options.length, 0)
  for (const msg of [
    'Office to dinner, no jacket for work, add the Evening blazer for dinner',
    'Đi làm rồi ăn tối, không áo khoác khi đi làm, thêm blazer đen cho hẹn tối',
  ]) {
    const q = parse(msg),
      opts = plan(q).options
    assert.ok(opts.length && opts.every((x) => !x.a[2] && x.b[2] === 'o4'), msg)
  }
})
test('A confirmed failure can be retried once with a new authorization and one fresh identity', async () => {
  const env = { DB: mockDB(), CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 1 }
  const origin = 'https://demo.example',
    ids = []
  let uploads = 0
  const call = (op, run, extra = {}, sid = 'b') =>
    handle(
      new Request(origin + '/api/' + op, {
        method: op === 'mode' ? 'GET' : 'POST',
        headers: {
          origin,
          cookie: 'nep_sid=' + sid.repeat(36),
          'x-nep': '1',
          'x-consent': 'adult-rights-review90',
          'x-item': 'b1',
          'x-chain': JSON.stringify({ run, index: 0, count: 1 }),
          ...extra,
        },
        body: op === 'start' ? fs.readFileSync('public/img/b1.jpg') : null,
      }),
      env,
      async (url, opts) => {
        if (url.endsWith('/images')) return Response.json({ id: 'upload' + ++uploads })
        if (url.endsWith('/tryons')) {
          ids.push(opts.headers['Idempotency-Key'])
          return Response.json({ id: 'job' + ids.length })
        }
        if (url.endsWith('/job1')) return Response.json({ status: 'failed' })
        if (url.endsWith('/job2'))
          return Response.json({ status: 'success', resultUrl: 'https://example.org/download' })
        if (url.endsWith('/download'))
          return new Response('fixture', { headers: { 'content-type': 'image/jpeg' } })
        throw Error('unexpected request')
      },
    )
  const a = crypto.randomUUID(),
    b = crypto.randomUUID()
  const first = await (await call('start', a)).json()
  assert.equal((await (await call('mode', a)).json()).available, 0)
  assert.equal((await call('start', b, { 'x-retry-refunded': first.key })).status, 409)
  const { refundKey } = await (await call('poll', a)).json()
  assert.equal(refundKey, first.key)
  assert.equal((await (await call('mode', a)).json()).available, 1)
  assert.equal((await call('start', b)).status, 422)
  assert.equal((await call('start', b, { 'x-retry-refunded': refundKey }, 'c')).status, 409)
  assert.equal((await call('start', a, { 'x-retry-refunded': refundKey })).status, 409)
  assert.equal(ids.length, 1)
  const auth = { 'x-retry-refunded': refundKey }
  await Promise.all([call('start', b, auth), call('start', b, auth)])
  assert.equal(new Set(ids).size, 2)
  assert.equal(uploads, 2)
  assert.equal(ids.length, 2)
  assert.equal((await (await call('mode', a)).json()).available, 0)
  assert.equal((await call('poll', a)).status, 422)
  assert.equal((await call('poll', b, {}, 'c')).status, 404)
  assert.equal(await (await call('poll', b)).text(), 'fixture')
  assert.equal(ids.length, 2)
  await call('erase', b)
  assert.equal((await call('poll', b)).status, 404)
})
test('Reversing dates moves the matching pins and layer rules, preserving shared exclusions and price cap', async () => {
  const { amendPlan, reversePlan } = await import('../lib/engine.mjs')
  for (const [message, edit] of [
    [
      'Office then dinner, no jacket for work, Evening blazer for dinner, no skirts or Poplin shirt under 2m',
      'Dinner then office',
    ],
    [
      'Đi làm rồi hẹn tối, không áo khoác khi đi làm, blazer đen cho hẹn tối, không váy hoặc sơ mi poplin dưới 2 triệu',
      'Hẹn tối rồi đi làm',
    ],
  ]) {
    const first = parse(message)
    for (const result of [reversePlan(first), amendPlan(first, parse(edit, first))]) {
      assert.equal(result.first, 'dinner')
      assert.equal(result.second, 'work')
      assert.equal(result.budget, 2000000)
      assert.deepEqual(result.pins, ['o4'])
      assert.deepEqual(result.exclude, ['t2'])
      const opts = plan(result).options
      assert.ok(
        opts.length &&
          opts.every((x) => x.a[2] === 'o4' && !x.b[2] && x.spend <= 2000000 && !x.a.includes('t2')),
      )
    }
  }
})
test('Opt-in receipts whitelist random positions, expire after 30 minutes, and never retain uploaded images or keys', async () => {
  const { validReceipts, lifetime } = await import('../lib/receipts.mjs')
  const now = 123456
  const row = { run: crypto.randomUUID(), count: 4, index: 1, expires: now + lifetime }
  assert.deepEqual(
    validReceipts(
      [{ ...row, jpeg: 'private', code: 'secret', key: 'upstream', product: 't1', consent: true }],
      now,
    ),
    [row],
  )
  assert.deepEqual(
    validReceipts(
      [
        null,
        { ...row, index: 4 },
        { ...row, run: 'garment-id' },
        { ...row, count: 7 },
        { ...row, expires: now + lifetime + 1 },
      ],
      now,
    ),
    [],
  )
  assert.deepEqual(validReceipts([row], now + lifetime), [])
})

test('Exclusions still work when a product precedes the category words', () => {
  for (const text of ['Dinner, no Poplin shirt or skirts', 'Ăn tối, không sơ mi poplin hoặc váy']) {
    const q = parse(text)
    assert.equal(q.onlyPants, true)
    assert.deepEqual(q.exclude, ['t2'])
  }
  for (const text of [
    'Dinner, no Poplin shirt or jackets',
    'Ăn tối, không sơ mi poplin hoặc áo khoác',
  ]) {
    const q = parse(text)
    assert.equal(q.layer, 'off')
    assert.deepEqual(q.exclude, ['t2'])
  }
})
test('A red, skirt and named product prohibition never turns into an instruction to wear one', () => {
  for (const input of [
    'Office then dinner, no red or skirts',
    'Đi làm rồi ăn tối, không màu đỏ hoặc chân váy',
    'Office then dinner, no skirts or red',
    'Công sở rồi hẹn tối, không chân váy hoặc màu đỏ',
    'Office to dinner, no red or skirts or Poplin shirt',
    'Đi làm rồi ăn tối, không màu đỏ hoặc chân váy hoặc sơ mi poplin',
  ]) {
    const q = parse(input),
      opts = plan(q).options
    assert.ok(q.onlyPants, input)
    assert.ok(q.avoid.includes('Poppy') && q.avoid.includes('Merlot'), input)
    assert.ok(
      opts.length &&
        opts.every((opt) =>
          [...opt.a, ...opt.b].every(
            (id) => !byId[id].en.includes('skirt') && !q.avoid.includes(byId[id].color),
          ),
        ),
      input,
    )
    if (/poplin/i.test(input)) assert.ok(opts.every((opt) => ![...opt.a, ...opt.b].includes('t2')))
  }
})
test('Two dates with dash, colon and bilingual negative follow-ups keep the correct order', async () => {
  const { amendPlan, reversePlan } = await import('../lib/engine.mjs')
  for (const [first, edit] of [
    ['Office – Poplin shirt, Dinner – Ribbed knit tank', 'No skirts for dinner'],
    ['Công sở – Sơ mi poplin, Hẹn tối – Áo dệt gân sát nách', 'Không chân váy cho hẹn tối'],
    ['Office: Poplin shirt, Dinner: Ribbed knit tank', 'No red for dinner'],
  ]) {
    const q = parse(first)
    assert.deepEqual(q.pins, ['t2'])
    assert.deepEqual(q.nextPins, ['t1'])
    for (const f of [q, reversePlan(q)]) {
      const r = amendPlan(f, parse(edit, f))
      assert.equal(r.first, f.first)
      assert.equal(r.second, f.second)
      const options = plan(r).options
      if (edit.includes('red')) assert.equal(options.length, 0)
      else
        assert.ok(
          options.length &&
            options.every(
              (o) =>
                o.a[1] === f.pins[0] &&
                o.b[1] === f.nextPins[0] &&
                !byId[o.a[0]].en.includes('skirt'),
            ),
        )
    }
  }
})
test('Global no-jacket rule remains binding despite stale automatic side defaults and an owned cardigan', async () => {
  const { amendPlan } = await import('../lib/engine.mjs')
  const q = { first: 'work', second: 'dinner', owned: ['o2'], budget: 900000 }
  assert.ok(plan(q).options.length)
  const blocked = amendPlan(q, parse('No jacket', q))
  assert.ok(blocked.noOuter)
  assert.equal(plan({ ...blocked, nextLayer: 'auto' }).options.length, 0)
  assert.equal(plan({ ...blocked, layer: 'auto', nextLayer: 'auto' }).options.length, 0)
})
test('Two attempts on the same SKU keep separate bytes and can only resume the authenticated catalogue sequence', async () => {
  const env = { DB: mockDB(), CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 4 }
  const origin = 'https://demo.example'
  const a = { run: crypto.randomUUID(), index: 0, count: 2, tail: ['t1'] },
    b = { ...a, run: crypto.randomUUID(), tail: ['t2'] }
  let i = 0
  const call = (chain, op, fixture = 'b1') =>
    handle(
      new Request(origin + '/api/' + op, {
        method: 'POST',
        headers: {
          origin,
          cookie: 'nep_sid=' + 'c'.repeat(36),
          'x-consent': 'adult-rights-review90',
          'x-nep': '1',
          'x-chain': JSON.stringify(chain),
          'x-item': 'b1',
        },
        body: op === 'start' ? fs.readFileSync('public/img/' + fixture + '.jpg') : null,
      }),
      env,
      async (url) => {
        if (url.endsWith('/images')) return Response.json({ id: 'up' + ++i })
        if (url.endsWith('/tryons')) return Response.json({ id: 'job' + i })
        if (url.includes('/tryons/'))
          return Response.json({
            status: 'success',
            resultUrl: 'https://test.invalid/' + url.split('/').at(-1),
          })
        return new Response(url.split('/').at(-1), { headers: { 'content-type': 'image/jpeg' } })
      },
    )
  await call(a, 'start')
  await call(b, 'start', 'b4')
  for (const [chain, expected] of [
    [b, 'job2'],
    [a, 'job1'],
  ]) {
    const r = await call(chain, 'poll')
    assert.equal(await r.text(), expected)
    assert.equal(r.headers.get('x-nep-can-resume'), '1')
  }
  await env.DB.prepare('UPDATE jobs SET last_poll=0').bind().run()
  const wrong = await call({ ...a, tail: b.tail }, 'poll')
  assert.equal(wrong.headers.has('x-nep-can-resume'), false)
  assert.equal(i, 2)
})
test('Explicit date-scoped exclusions preserve positive pins, order and saved constraints in either language', async () => {
  const { reversePlan, amendPlan, editPlan } = await import('../lib/engine.mjs')
  const { snapshotPlan } = await import('../lib/saved-plan.mjs')
  for (const instruction of [
    'Office with Poplin shirt, dinner without Poplin shirt',
    'Công sở mặc sơ mi poplin, hẹn tối không mặc sơ mi poplin',
    'Dinner without Poplin shirt, office with Poplin shirt',
    'Hẹn tối không mặc sơ mi poplin, công sở mặc sơ mi poplin',
  ]) {
    const q = amendPlan({}, parse(instruction))
    assert.deepEqual(q.excludeByOccasion, { dinner: ['t2'] }, instruction)
    for (const f of [q, reversePlan(q)]) {
      const r = plan(f)
      assert.ok(
        r.options.length &&
          r.options.every(
            (o) =>
              o[f.first === 'work' ? 'a' : 'b'].includes('t2') &&
              !o[f.first === 'work' ? 'b' : 'a'].includes('t2'),
          ),
        instruction,
      )
      const saved = snapshotPlan(r.options[0], f)
      assert.deepEqual(saved.filters.excludeByOccasion, f.excludeByOccasion)
    }
  }
  const q = parse('Office then dinner, Evening blazer for dinner, no skirts under 2m')
  const change = editPlan(q, { side: 'b', swap: 'outer', pins: ['b4', 't1', 'o2'], pick: 'o2' })
  assert.equal(change.blazerOnly, false)
  assert.ok(plan(change).options.every((x) => x.b[2] === 'o2' && !x.a[2] && x.spend <= 2000000))
  assert.ok(plan(change).options.length > 0)
})
test('A matching but depleted size is an inventory issue, with an in-stock suggested replacement', async () => {
  const { recover } = await import('../lib/repair.mjs')
  const q = { first: 'work', second: '', body: { chest: 76, waist: 58 } }
  const r = recover({ first: 'work', second: '', a: ['b4', 't5'], b: [] }, q)
  assert.ok(r.evidence.find((x) => x.id === 't5').unavailable)
  assert.ok(r.changes.length > 0)
  assert.ok(r.changes.every((c) => c.from === 't5' && c.fit.row.units > 0))
})
test('Prolonged full start window sends no portrait until the job can be accepted and uploads only once', async () => {
  const DB = mockDB()
  for (let i = 0; i < 12; i++)
    await DB.prepare('INSERT INTO usage_tick VALUES(?,?)').bind('starts', Date.now()).run()
  const calls = []
  const origin = 'https://demo.example',
    run = crypto.randomUUID()
  const attempt = () =>
    handle(
      new Request(origin + '/api/start', {
        method: 'POST',
        headers: {
          origin,
          cookie: 'nep_sid=' + 'e'.repeat(36),
          'x-nep': '1',
          'x-consent': 'adult-rights-review90',
          'x-item': 't1',
          'x-chain': JSON.stringify({ run, index: 0, count: 1 }),
        },
        body: fs.readFileSync('public/img/b1.jpg'),
      }),
      { DB, CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 1 },
      async (url) => {
        calls.push(url.split('/').at(-1))
        return Response.json({ id: 'ok' })
      },
    )
  for (let i = 0; i < 5; i++) assert.equal((await attempt()).status, 202)
  assert.deepEqual(calls, [])
  await DB.prepare('DELETE FROM usage_tick').bind().run()
  assert.equal((await attempt()).status, 200)
  assert.deepEqual(calls, ['images', 'tryons'])
})
test('Amendments to one date retain scoped colours, layers, pins, budget and the untouched outfit through reload', async () => {
  const { amendPlan, reversePlan } = await import('../lib/engine.mjs')
  const { snapshotPlan } = await import('../lib/saved-plan.mjs')
  for (const [first, layer, colour] of [
    [
      'Office – Ribbed knit tank, Dinner – Poplin shirt under 2m',
      'Dinner: no jacket',
      'No red for dinner',
    ],
    [
      'Công sở – Áo dệt gân sát nách, Hẹn tối – Sơ mi poplin dưới 2 triệu',
      'Hẹn tối: không áo khoác',
      'Không màu đỏ cho hẹn tối',
    ],
  ]) {
    const initial = parse(first)
    for (const schedule of [initial, reversePlan(initial)]) {
      const l = amendPlan(schedule, parse(layer, schedule))
      const q = amendPlan(l, parse(colour, l))
      assert.equal(q.first, schedule.first)
      assert.equal(q.second, schedule.second)
      assert.deepEqual(q.pins, schedule.pins)
      assert.deepEqual(q.nextPins, schedule.nextPins)
      assert.equal(q.budget, 2000000)
      assert.ok(q.avoidByOccasion.dinner.includes('Merlot') && !q.avoidByOccasion.work)
      assert.equal(q[q.first === 'dinner' ? 'layer' : 'nextLayer'], 'off')
      const a = plan(q)
      assert.ok(
        a.options.length &&
          a.options.every(
            (x) =>
              x[q.first === 'work' ? 'a' : 'b'].includes('t1') &&
              x[q.first === 'dinner' ? 'a' : 'b'][1] === 't2',
          ),
      )
      const stored = snapshotPlan(a.options[0], q)
      assert.ok(stored.filters.avoidByOccasion.dinner.includes('Merlot'))
      assert.equal(plan({ ...stored, ...stored.filters }).options[0].key, a.options[0].key)
    }
  }
})
test('Only-for pins cannot silently spread to both dates when a jacket already consumes the one change', async () => {
  const { reversePlan } = await import('../lib/engine.mjs')
  const { snapshotPlan } = await import('../lib/saved-plan.mjs')
  for (const msg of [
    'Office then dinner, Ribbed knit tank only for dinner, blazer only for dinner',
    'Đi làm rồi hẹn tối, áo dệt gân sát nách chỉ cho hẹn tối, blazer chỉ cho hẹn tối',
  ]) {
    const q = parse(msg)
    for (const f of [q, reversePlan(q)]) {
      assert.equal(plan(f).error, 'twoChanges', msg)
      const without = { ...f, layer: 'off', nextLayer: 'off', blazerOnly: false }
      const result = plan(without)
      assert.ok(
        result.options.length &&
          result.options.every(
            (x) =>
              !x[f.first === 'work' ? 'a' : 'b'].includes('t1') &&
              x[f.first === 'work' ? 'b' : 'a'].includes('t1'),
          ),
      )
      assert.deepEqual(snapshotPlan(result.options[0], without).filters.excludeByOccasion.work, [
        't1',
      ])
    }
  }
  for (const msg of [
    'Office without red, dinner with Ribbed knit tank',
    'Công sở không màu đỏ, hẹn tối mặc áo dệt gân sát nách',
  ]) {
    const q = parse(msg)
    assert.deepEqual(q.avoidByOccasion.work, ['Poppy', 'Merlot'])
    for (const f of [q, reversePlan(q)]) {
      const opts = plan(f).options
      assert.ok(
        opts.length &&
          opts.every(
            (x) =>
              !x[f.first === 'work' ? 'a' : 'b'].includes('t1') &&
              x[f.first === 'work' ? 'b' : 'a'].includes('t1'),
          ),
      )
    }
  }
})
test('Direct date replacements equal removing and re-adding the date, without stale pins', async () => {
  const { scheduleFor } = await import('../lib/engine.mjs')
  const q = {
    first: 'work',
    second: 'dinner',
    pins: ['b1'],
    nextPins: ['t2'],
    budget: 2000000,
    excludeByOccasion: { work: ['t3'], dinner: ['t1'] },
  }
  const next = scheduleFor(q, 'work', 'event')
  assert.deepEqual(next, scheduleFor(scheduleFor(q, 'work'), 'work', 'event'))
  assert.deepEqual(next.nextPins, [])
  assert.deepEqual(next.excludeByOccasion, { work: ['t3'] })
  assert.deepEqual(next.pins, ['b1'])
  assert.equal(next.budget, 2000000)
  assert.ok(plan(next).options.length)
})
test('Cancelling all unstarted places in the current session never touches uploads, uncertain jobs, submitted work or another visitor', async () => {
  const sid = 'c'.repeat(36),
    other = 'd'.repeat(36)
  const DB = mockDB(),
    env = { DB, CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 6 },
    url = 'https://demo.example'
  for (const [i, state] of [
    'held',
    'held',
    'uploading',
    'uncertain',
    'pending',
    'success',
  ].entries()) {
    await DB.prepare("INSERT INTO jobs(key,sid,pool,started,state) VALUES(?,?,'public',?,?)")
      .bind('q' + i, i === 0 ? other : sid, Date.now(), state)
      .run()
  }
  const request = (op) =>
    handle(
      new Request(url + '/api/' + op, {
        method: op === 'mode' ? 'GET' : 'POST',
        headers: {
          origin: url,
          'x-nep': '1',
          'x-release-held': 'this-session',
          cookie: 'nep_sid=' + sid,
        },
      }),
      env,
    )
  assert.equal((await (await request('mode')).json()).unstarted, 1)
  assert.equal((await (await request('release')).json()).places, 1)
  assert.equal((await (await request('release')).json()).places, 0)
  assert.equal(await DB.prepare('SELECT COUNT(*) AS n FROM jobs').bind().first('n'), 5)
  assert.equal(await DB.prepare("SELECT sid FROM jobs WHERE state='held'").bind().first('sid'), other)
})
test('Travel shorts restrictions are enforced or produce an actionable budget gap in both languages', () => {
  for (const text of [
    'Summer trip then weekend, no shorts, under 1m',
    'Du lịch hè rồi cuối tuần, không mặc quần short dưới 1 triệu',
    'Du lịch rồi cuối tuần, không quần đùi dưới 1 triệu',
  ]) {
    const q = parse(text)
    assert.ok(q.exclude?.includes('b6'), text)
    assert.equal(plan(q).error, 'budget', text)
    const opts = plan({ ...q, budget: null }).options
    assert.ok(opts.length && opts.every((x) => ![...x.a, ...x.b].includes('b6')))
  }
})
test('Changing the first date in the picker and through the planner removes exactly the same outdated rules', async () => {
  const { editPlan, scheduleFor } = await import('../lib/engine.mjs')
  const q = parse('Office with Everyday tee, dinner with Ribbed knit tank')
  const picked = editPlan(q, { first: 'event', pins: q.pins })
  const direct = scheduleFor(q, 'event', 'dinner')
  assert.deepEqual(picked, direct)
  assert.deepEqual(picked.nextPins, ['t1'])
  assert.equal(plan(picked).options[0].key, plan(direct).options[0].key)
})
test('Two tabs: erasure during provider body transfer suppresses a late successful response', async () => {
  const DB = mockDB(),
    env = { DB, CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 1 }
  const origin = 'https://demo.example',
    sid = 'c'.repeat(36),
    key = 'd'.repeat(64)
  await DB.prepare(
    "INSERT INTO jobs(key,sid,pool,started,state,upstream) VALUES(?,?,'public',?,'pending','mock-job')",
  )
    .bind(key, sid, Date.now())
    .run()
  let finish, started
  const waiting = new Promise((r) => {
    started = r
  })
  const call = (op) =>
    handle(
      new Request(origin + '/api/' + op, {
        method: 'POST',
        headers: { origin, cookie: 'nep_sid=' + sid, 'x-nep': '1', 'x-job': key },
      }),
      env,
      async (url) => {
        if (url.endsWith('/mock-job'))
          return Response.json({ status: 'success', resultUrl: 'https://example.invalid/result' })
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('original'))
              finish = () => {
                controller.enqueue(new TextEncoder().encode(' tail'))
                controller.close()
              }
              started()
            },
          }),
          { headers: { 'content-type': 'image/jpeg' } },
        )
      },
    )
  const poll = call('poll')
  await waiting
  assert.ok((await call('erase')).ok)
  finish()
  const result = await poll
  assert.equal(result.status, 410)
  assert.doesNotMatch(await result.text(), /original|tail/)
})
test('An erase during a slow first upload invalidates the original consent and prevents all provider calls', async () => {
  const env = { DB: mockDB(), CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 2 }
  const origin = 'https://demo.example'
  let finish,
    reading,
    calls = 0
  const gate = new Promise((r) => {
    reading = r
  })
  const fixture = fs.readFileSync('public/img/b1.jpg')
  const make = (op, body) =>
    new Request(origin + '/api/' + op, {
      method: 'POST',
      headers: {
        origin,
        cookie: 'nep_sid=' + 'b'.repeat(36),
        'x-nep': '1',
        'x-consent': 'adult-rights-review90',
        'x-item': 'b1',
      },
      body,
    })
  const req = make('start', fixture)
  req.arrayBuffer = async () => {
    reading()
    return new Promise((r) => {
      finish = () =>
        r(fixture.buffer.slice(fixture.byteOffset, fixture.byteOffset + fixture.byteLength))
    })
  }
  const result = handle(req, env, async () => {
    calls++
    return Response.json({ id: 'unexpected' })
  })
  await gate
  assert.equal((await handle(make('erase'), env)).status, 200)
  finish()
  assert.equal((await (await result).json()).code, 'STALE_CONSENT')
  const late = await handle(make('start', fixture), env, async () => {
    calls++
    return Response.json({ id: 'unexpected' })
  })
  assert.equal(late.status, 409)
  assert.equal(calls, 0)
})
test('Bilingual conversational cardigan substitution equals the picker and keeps the dinner pin, cap and prior exclusions', async () => {
  const { amendPlan } = await import('../lib/engine.mjs')
  const base = parse(
    'Office then dinner, add the Evening blazer for dinner, no skirts, no Poplin shirt, under 2m',
  )
  for (const message of [
    'Use the Cropped cardigan instead',
    'Replace the Evening blazer with the Cropped cardigan',
    'Thay blazer đen bằng áo len khoác ngắn',
    'Áo len khoác ngắn cho hẹn tối',
  ]) {
    const q = amendPlan(base, parse(message, base))
    assert.equal(q.blazerOnly, false, message)
    assert.deepEqual(q.nextPins, ['o2'], message)
    assert.deepEqual(q.exclude, ['t2'])
    assert.equal(q.budget, 2000000)
    const opts = plan(q).options
    assert.ok(
      opts.length > 0 &&
        opts.every((x) => x.b[2] === 'o2' && !x.a[2] && !x.a.includes('t2') && x.spend <= 2000000),
    )
  }
})
test('No black and no skirts applies simultaneously, persists across reversal and reload, or shows the gap', async () => {
  const { reversePlan } = await import('../lib/engine.mjs')
  const { snapshotPlan } = await import('../lib/saved-plan.mjs')
  for (const msg of [
    'Office then dinner, no skirts, no black, under 1.3m',
    'Đi làm rồi ăn tối, không váy, không màu đen, dưới 1,3 triệu',
  ]) {
    const q = parse(msg)
    assert.ok(q.avoid.includes('Black'))
    assert.equal(q.onlyPants, true)
    for (const f of [q, reversePlan(q)]) {
      const r = plan(f)
      assert.ok(r.options.length || r.error === 'budget')
      const best = plan({ ...f, budget: 2000000 }).options
      assert.ok(
        best.length &&
          best.every((x) =>
            [...x.a, ...x.b].every(
              (id) => byId[id].color !== 'Black' && !byId[id].en.includes('skirt'),
            ),
          ),
      )
      assert.deepEqual(snapshotPlan(best[0], f).filters.avoid, ['Black'])
    }
  }
})
