import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Miniflare } from 'miniflare'
import { byId } from '../lib/catalog.mjs'
import { makeQueue, prefix, progressOf, addOnForm } from '../lib/layers.mjs'
import { sequence, runLayer, trackedLayer } from '../lib/try.mjs'
import { handle } from '../lib/provider.mjs'
const noop = () => {}
const controller = () => new AbortController().signal
const image = (body) => new Blob([body], { type: 'image/jpeg' })
const steps = makeQueue(
  [byId.o1, byId.t1, byId.b1],
  [
    { id: 'scarf_1', kind: 'scarf', file: image('A') },
    { id: 'bag_2', kind: 'bag', file: image('B') },
  ],
)
test('Five-piece run serializes steps and feeds each exact result into its successor', async () => {
  const trace = [],
    cache = {}
  let concurrent = 0
  await sequence(steps, image('p'), cache, '', controller(), noop, async (input, item) => {
    assert.equal(++concurrent, 1)
    const k = item.id || item
    trace.push([await input.text(), k])
    concurrent--
    return image(k)
  })
  assert.deepEqual(trace, [
    ['p', 'b1'],
    ['b1', 't1'],
    ['t1', 'o1'],
    ['o1', 'scarf_1'],
    ['scarf_1', 'bag_2'],
  ])
  assert.equal(await cache[prefix(steps, 5)].file.text(), 'bag_2')
  assert.equal(progressOf(steps, cache).remaining, 0)
})
test('Pause after current output, retry the interrupted layer, reuse only complete prefixes', async () => {
  const cache = {},
    calls = []
  const provider = async (file, id) => {
    calls.push(id)
    if (calls.length === 2) throw Error('RESULT_DOWNLOAD')
    return image(id)
  }
  const run = (shouldStop) =>
    sequence(steps.slice(0, 3), image('original'), cache, '', controller(), noop, provider, {
      shouldStop,
    })
  assert.equal(await run(() => true), null)
  assert.equal(await cache.b1.file.text(), 'b1')
  await assert.rejects(
    run(() => false),
    /RESULT_DOWNLOAD/,
  )
  assert.equal(progressOf(steps, cache).remaining, 4)
  await run(() => false)
  assert.deepEqual(calls, ['b1', 't1', 't1', 'o1'])
})
test('A transient result failure retries the poll only, including after an HTTP 503', async () => {
  const trace = []
  const out = await runLayer(
    image('p'),
    'b1',
    '',
    controller(),
    noop,
    async (part) => {
      trace.push(part)
      return trace.length === 1
        ? Response.json({ key: 'queued' })
        : trace.length === 2
          ? Response.json({ code: 'RESULT_DOWNLOAD' }, { status: 503 })
          : new Response('original', { headers: { 'content-type': 'image/jpeg' } })
    },
    async () => {},
  )
  assert.deepEqual(trace, ['start', 'poll', 'poll'])
  assert.equal(await out.text(), 'original')
})
test('workerd regression: poll success returns AI-labeled bytes without redirect exceptions', async () => {
  const code = readFileSync(new URL('../lib/provider.mjs', import.meta.url), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '')
  const script =
    code +
    `
 export default {async fetch(req){
 const DB={prepare(){return {bind(){return {async first(){return {upstream:'previous'}},async run(){return {meta:{changes:1}}}}}}}}
 return safeTest(req,DB)
 }}
 async function safeTest(req,DB) {
 return handle(req,{DB,CLOTHSY_API_KEY:'mock'},async(url,opts)=>{
  if(url.includes('/tryons/'))return Response.json({status:'success',resultUrl:'https://cdn.example/result'})
  const check=new Request(url,opts)
  if(check.redirect!=='manual'||check.headers.has('authorization'))throw Error('request options')
  return new Response('unchanged XMP',{headers:{'Content-Type':'image/jpeg'}})
 })
 }`
  const mf = new Miniflare({ modules: true, script, compatibilityDate: '2026-04-05' })
  try {
    const r = await mf.dispatchFetch('https://demo.example/api/poll', {
      method: 'POST',
      headers: {
        origin: 'https://demo.example',
        cookie: 'nep_sid=' + 'a'.repeat(36),
        'x-nep': '1',
        'x-job': 'b'.repeat(64),
      },
    })
    assert.equal(r.status, 200)
    assert.equal(r.headers.get('content-type'), 'image/jpeg')
    assert.equal(await r.text(), 'unchanged XMP')
  } finally {
    await mf.dispose()
  }
})
test('additional accessories are self-supplied files with fixed titles, separate upload IDs and content keys', async () => {
  const DB = {
    prepare() {
      return {
        bind() {
          return {
            async first() {
              return { state: 'uploading' }
            },
            async run() {
              return { meta: { changes: 1 } }
            },
          }
        },
      }
    },
  }
  const garment = image(readFileSync('public/img/t1.jpg')),
    person = image(readFileSync('public/img/b1.jpg'))
  const body = addOnForm(person, { kind: 'scarf', file: garment })
  let uploads = 0,
    sent
  const x = await handle(
    new Request('https://demo.example/api/start', {
      method: 'POST',
      headers: {
        origin: 'https://demo.example',
        'x-nep': '1',
        cookie: 'nep_sid=' + 'c'.repeat(36),
        'x-item': 'accessory',
        'x-consent': 'adult-rights-review90',
      },
      body,
    }),
    { DB, PUBLIC_LAYERS: 5, CLOTHSY_API_KEY: 'mock' },
    async (url, opts) => {
      if (url.endsWith('/images')) return Response.json({ id: 'id' + ++uploads })
      sent = JSON.parse(opts.body)
      return Response.json({ id: 'job' })
    },
  )
  assert.equal(x.status, 200)
  assert.equal(sent.personImageId, 'id1')
  assert.equal(sent.garmentImageId, 'id2')
  assert.match(sent.title, /Scarf/)
  assert.throws(() => addOnForm(person, { kind: 'random', file: garment }), /INVALID_ACCESSORY/)
})
test('An accepted last step survives a lost poll and can be retrieved with zero new starts', async () => {
  const slots = new Map(),
    trace = []
  const call = async (part, _, headers) => {
    trace.push(part)
    if (part === 'start') return Response.json({ key: 'accepted' })
    assert.equal(headers['x-job'], 'accepted')
    if (trace.length === 2) return Response.json({ code: 'NO_RESULT' }, { status: 409 })
    return new Response('success', { headers: { 'content-type': 'image/jpeg' } })
  }
  const run = () =>
    trackedLayer(
      slots,
      'b1-t1',
      image('first'),
      't1',
      '',
      controller(),
      noop,
      null,
      call,
      async () => {},
    )
  await assert.rejects(run(), /NO_RESULT/)
  assert.equal(slots.has('b1-t1'), true)
  assert.equal(slots.has('b1-t2'), false)
  assert.equal(await (await run()).text(), 'success')
  assert.deepEqual(trace, ['start', 'poll', 'poll'])
  assert.equal(slots.size, 0)
})
test('A terminal poll error removes the in-tab recovery handle', async () => {
  const slots = new Map([['b1', 'accepted']])
  await assert.rejects(
    trackedLayer(slots, 'b1', image('p'), 'b1', '', controller(), noop, null, async (type) => {
      assert.equal(type, 'poll')
      return Response.json({ code: 'EXPIRED' }, { status: 410 })
    }),
    /EXPIRED/,
  )
  assert.equal(slots.size, 0)
})
test('Lost start and retries at the client only poll by saved position on reopen', async () => {
  const pending = new Map(),
    stages = []
  const position = { run: crypto.randomUUID(), index: 1, count: 2 }
  const send = async (path, body, headers) => {
    assert.deepEqual(JSON.parse(headers['x-chain']), position)
    stages.push(path)
    if (path === 'start') throw Error('response lost')
    assert.equal(body, null)
    return new Response('top', { headers: { 'content-type': 'image/jpeg' } })
  }
  const args = [
    pending,
    'b1-t1',
    image('input'),
    't1',
    '',
    controller(),
    noop,
    null,
    send,
    async () => {},
  ]
  await assert.rejects(trackedLayer(...args, position), /NETWORK/)
  assert.deepEqual(pending.get('b1-t1'), position)
  assert.equal(await (await trackedLayer(...args)).text(), 'top')
  assert.deepEqual(stages, ['start', 'start', 'start', 'poll'])
  assert.equal(pending.size, 0)
})
