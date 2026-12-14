import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { Miniflare } from 'miniflare'
import { resolve } from 'node:path'

// Load the shipped Worker handler with real Web APIs and D1 emulation.
// Only outbound provider transport is substituted. The fixture contains no photos of people.
test('Workerd + D1: last outfit reservation, rejected competitor, lost acknowledgement, retrieval and deletion', async () => {
  const code = `import {handle} from './lib/provider.mjs'
    export default {fetch(request,env){
      const send=async url=>{
        if(url.endsWith('/images'))return Response.json({id:'uploaded'})
        if(url.endsWith('/tryons'))return Response.json({id:'rendered'})
        if(url.endsWith('/tryons/rendered'))return Response.json({status:'success',resultUrl:'https://example.org/download'})
        if(url==='https://example.org/download')return new Response('original fixture bytes',{headers:{'content-type':'image/jpeg'}})
        throw Error('Unexpected provider call')
      }
      return handle(request,{DB:env.DB,PUBLIC_LAYERS:3,CLOTHSY_API_KEY:'fixture'},send)
    }}
  `
  const mf = new Miniflare({
    modules: [
      { type: 'ESModule', path: resolve('queue-entry.mjs'), contents: code },
      ...['provider', 'validate', 'catalog', 'wardrobe', 'layers', 'stock', 'stock-snapshot'].map(
        (name) => ({ type: 'ESModule', path: resolve('lib/' + name + '.mjs') }),
      ),
    ],
    d1Databases: ['DB'],
    compatibilityDate: '2026-04-05',
  })
  const origin = 'https://demo.example'
  const chain = { run: crypto.randomUUID(), count: 3 }
  try {
    const db = await mf.getD1Database('DB')
    for (const name of readdirSync('drizzle')
      .filter((x) => x.endsWith('.sql'))
      .sort()) {
      const sql = readFileSync('drizzle/' + name, 'utf8').replaceAll('--> statement-breakpoint', '')
      for (const q of sql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean))
        await db.prepare(q).run()
    }
    const req = (sid, path, index = 0) =>
      mf.dispatchFetch(origin + '/api/' + path, {
        method: path === 'mode' ? 'GET' : 'POST',
        headers: {
          origin,
          cookie: 'nep_sid=' + sid.repeat(36),
          'x-nep': '1',
          'x-consent': 'adult-rights-review90',
          'x-chain': JSON.stringify({ ...chain, index }),
          'x-item': ['b1', 't1', 'o1'][index],
        },
        body: path === 'start' ? readFileSync('public/img/b1.jpg') : null,
      })
    const results = await Promise.all(['a', 'b'].map((id) => req(id, 'start')))
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 402])
    const user = results[0].ok ? 'a' : 'b'
    assert.equal((await (await req(user, 'mode')).json()).available, 0)
    for (const index of [1, 2]) assert.equal((await req(user, 'start', index)).status, 200)
    // Do not read the key from the start response. Look up the step by position.
    assert.equal(await (await req(user, 'poll', 2)).text(), 'original fixture bytes')
    assert.equal(
      (await db.prepare("SELECT count(*) AS n FROM usage_tick WHERE kind='starts'").first()).n,
      3,
    )
    assert.equal((await req(user, 'erase')).status, 200)
    assert.equal((await req(user, 'poll', 2)).status, 404)
  } finally {
    await mf.dispose()
  }
})
