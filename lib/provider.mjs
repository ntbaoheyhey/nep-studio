import { wardrobeTypes, validatePlan } from './wardrobe.mjs'
import { extras } from './layers.mjs'
import { byId } from './catalog.mjs'
import { photoError, validProduct } from './validate.mjs'
const base = 'https://api.clothsyai.fabricvton.com/api/v1'
const hash = async (b) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
const digest = (s) => hash(new TextEncoder().encode(s))
const json = (body, status = 200, extra = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'private, no-store', ...extra } })
const error = (code, status = 400) => json({ code }, status)
const delay = (s = 3) => json({ state: 'waiting', retry: s }, 202)
const isJob = (s) => /^[0-9a-f]{64}$/.test(s)
export function dimensions(b) {
  const d = new DataView(b.buffer, b.byteOffset, b.length)
  if (b.length < 25) return []
  if (
    d.getUint32(0) === 0x89504e47 &&
    d.getUint32(4) === 0x0d0a1a0a &&
    d.getUint32(12) === 0x49484452
  )
    return ['image/png', d.getUint32(16), d.getUint32(20)]
  if (d.getUint16(0) !== 0xffd8) return []
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 255) break
    if ([192, 193, 194].includes(b[i + 1]))
      return ['image/jpeg', d.getUint16(i + 7), d.getUint16(i + 5)]
    const size = d.getUint16(i + 2)
    if (size < 2) break
    i += 2 + size
  }
  return []
}
export async function requestAPI(token, route, init = {}, send = fetch) {
  const r = await send(base + route, {
    ...init,
    headers: { ...init.headers, Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(20000),
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) {
    const retry = r.status === 429 || r.status >= 500
    throw {
      status: r.status,
      code: data.code || 'UNAVAILABLE',
      retry: retry ? Math.max(3, Number(r.headers.get('retry-after')) || 3) : 0,
    }
  }
  return data
}
const sessionLimit = 6
export const reservation = `INSERT OR IGNORE INTO jobs (key,sid,pool,started) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM jobs WHERE pool=?)<? AND (SELECT COUNT(*) FROM jobs WHERE sid=? AND started>?)<${sessionLimit} AND (SELECT COUNT(*) FROM jobs WHERE started>?)<12`
export const caps = (env, pool) =>
  Math.max(0, Math.floor(Number(pool === 'judges' ? env.RESERVED_LAYERS : env.PUBLIC_LAYERS) || 0))
export async function handle(request, env, send = fetch) {
  const u = new URL(request.url),
    path = u.pathname.split('/').pop(),
    db = env.DB
  const token = env.CLOTHSY_API_KEY
  const now = Date.now()
  const sid = request.headers.get('cookie')?.match(/(?:^|; )nep_sid=([a-f0-9-]{36})(?:;|$)/)?.[1]
  const cookie =
    'nep_sid=' +
    (sid || crypto.randomUUID()) +
    '; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400' +
    (u.protocol === 'https:' ? '; Secure' : '')
  if (path === 'mode' && request.method === 'GET') {
    const live = !!(token && db && (caps(env, 'public') || caps(env, 'judges')))
    const { used, sessionUsed } = live
      ? await db
          .prepare(
            "SELECT COUNT(CASE WHEN pool='public' THEN 1 END) AS used, COUNT(CASE WHEN sid=? AND started>? THEN 1 END) AS sessionUsed FROM jobs",
          )
          .bind(sid || '', now - 86400000)
          .first()
      : { used: 0, sessionUsed: 0 }
    // The public pool and a visitor's rolling limit are independent. Never return private pool details.
    const sessionRemaining = live ? Math.max(0, sessionLimit - sessionUsed) : 0
    return json(
      { live, sessionRemaining, available: live ? Math.max(0, caps(env, 'public') - used) : 0 },
      200,
      {
        'set-cookie': cookie,
      },
    )
  }
  if (
    !sid ||
    request.method !== 'POST' ||
    request.headers.get('origin') !== u.origin ||
    request.headers.get('x-nep') !== '1'
  )
    return error('SESSION', 403)
  if (!db) return error('OFFLINE', 503)
  const sql = (q, ...args) => db.prepare(q).bind(...args)
  if (path === 'erase') {
    await sql(
      "UPDATE jobs SET upstream=NULL, state='erased', key=lower(hex(randomblob(32))) WHERE sid=? AND state!='erased'",
      sid,
    ).run()
    return json({ erased: true })
  }
  if (path === 'brand') {
    if (Number(request.headers.get('content-length') || 0) > 1400000)
      return error('IMAGE_TOO_LARGE', 413)
    const form = await request.formData(),
      p = JSON.parse(form.get('product')),
      file = form.get('image')
    if (
      !file ||
      file.size > 1200000 ||
      form.get('confirmed') !== 'yes' ||
      validProduct(p).length ||
      JSON.stringify(p).length > 9000
    )
      return error('INVALID_PRODUCT')
    const bytes = await file.arrayBuffer(),
      [type, w, h] = dimensions(new Uint8Array(bytes))
    if (type !== 'image/jpeg' || photoError(type, file.size, w, h)) return error('INVALID_PRODUCT')
    const id = crypto.randomUUID()
    let a = await sql(
      'INSERT INTO submissions SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM submissions)<40',
      id,
      now,
      JSON.stringify(p),
      bytes,
    ).run()
    return a.meta.changes ? json({ id }) : error('QUEUE_FULL', 429)
  }
  if (!token) return error('OFFLINE', 503)
  // The quota ledger survives deletion. It contains no photos, URLs or measurements.
  await sql(
    "UPDATE jobs SET upstream=NULL, sid='deleted', state='erased' WHERE started<? AND sid!='deleted'",
    now - 86400000,
  ).run()
  const api = (route, opts) => requestAPI(token, route, opts, send)
  // Count individual network attempts across isolates, including retries.
  const slot = async (kind, limit) => {
    const current = Date.now()
    await sql('DELETE FROM usage_tick WHERE time_ms<?', current - 61000).run()
    const claim = await sql(
      'INSERT INTO usage_tick SELECT ?,? WHERE (SELECT COUNT(*) FROM usage_tick WHERE kind=? AND time_ms>?)<?',
      kind,
      current,
      kind,
      current - 61000,
      limit,
    ).run()
    return !!claim.meta.changes
  }
  if (path === 'start') {
    if (request.headers.get('x-consent') !== 'adult-rights-review90')
      return error('CONSENT_REQUIRED', 403)
    const personal = request.headers.get('x-item') === 'wardrobe'
    const accessory = personal || request.headers.get('x-item') === 'accessory'
    const spec = personal ? wardrobeTypes : extras
    const approved = request.headers.get('x-outfit')
    if (personal && !approved) return error('INVALID_PLAN')
    let sku = request.headers.get('x-item')
    let item, person, extraBytes, extraType
    if (accessory) {
      if (
        !request.headers.get('content-type')?.startsWith('multipart/form-data') ||
        Number(request.headers.get('content-length') || 0) > 8100000
      )
        return error('INVALID_ACCESSORY')
      const form = await request.formData()
      const kind = form.get('kind'),
        garment = form.get('item'),
        photo = form.get('person')
      if (
        !Object.hasOwn(spec, kind) ||
        !garment?.size ||
        !photo?.size ||
        photo.size > 4000000 ||
        garment.size > 4000000
      )
        return error('INVALID_ACCESSORY')
      extraBytes = await garment.arrayBuffer()
      const [mime, w, h] = dimensions(new Uint8Array(extraBytes))
      if (photoError(mime, garment.size, w, h)) return error('INVALID_ACCESSORY')
      extraType = mime
      if (personal) sku = 'own:' + kind
      item = {
        id: (personal ? 'mine-' : 'addon-') + kind + '-' + (await hash(extraBytes)),
        title: spec[kind].title,
      }
      person = await photo.arrayBuffer()
    } else {
      item = byId[request.headers.get('x-item')]
      if (!item?.image || Number(request.headers.get('content-length') || 0) > 4000000)
        return error('INVALID_IMAGE')
      person = await request.arrayBuffer()
    }
    const [type, w, h] = dimensions(new Uint8Array(person))
    if (photoError(type, person.byteLength, w, h, true)) return error('INVALID_IMAGE')
    const pool =
      env.JUDGE_CODE && request.headers.get('x-judge') === env.JUDGE_CODE ? 'judges' : 'public'
    if (request.headers.get('x-judge') && pool !== 'judges') return error('BAD_CODE', 403)
    const cap = caps(env, pool)
    const key = await digest([sid, await hash(person), item.id, item.title].join('|'))
    if (approved) {
      let declaration
      try {
        declaration = JSON.parse(approved)
      } catch {
        return error('INVALID_PLAN')
      }
      if (!validatePlan(declaration, byId, declaration?.step, sku)) return error('INVALID_PLAN')
      const { step, run, steps, limit } = declaration
      const batch = await digest(sid + '|' + run)
      const signature = await digest(JSON.stringify([steps, limit]))
      await sql('DELETE FROM outfit_limits WHERE created<?', now - 86400000).run()
      // Immutable per-run slots. An identical retry may use its original slot.
      const grant = await sql(
        'INSERT OR IGNORE INTO outfit_limits(run_hash,step,plan_hash,item_hash,created) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM outfit_limits WHERE run_hash=? AND plan_hash!=?)',
        batch,
        step,
        signature,
        key,
        now,
        batch,
        signature,
      ).run()
      if (!grant.meta.changes) {
        const existing = await sql(
          'SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=? AND plan_hash=?',
          batch,
          step,
          signature,
        ).first('item_hash')
        if (existing !== key) return error('INVALID_PLAN', 409)
      }
    }
    const a = await sql(
      reservation,
      key,
      sid,
      pool,
      now,
      pool,
      cap,
      sid,
      now - 86400000,
      now - 61000,
    ).run()
    const job = await sql('SELECT * FROM jobs WHERE key=? AND sid=?', key, sid).first()
    if (!job) {
      const full = (await sql('SELECT COUNT(*) AS n FROM jobs WHERE pool=?', pool).first('n')) >= cap
      const maxed =
        (await sql(
          'SELECT COUNT(*) AS n FROM jobs WHERE sid=? AND started>?',
          sid,
          now - 86400000,
        ).first('n')) >= sessionLimit
      return full || maxed ? error('LIMIT', 402) : delay(6)
    }
    if (job.upstream) return json({ key })
    if (job.state === 'failed') return error('REJECTED', 422)
    if (!a.meta.changes) {
      const lock = await sql(
        "UPDATE jobs SET last_poll=?, state='new' WHERE key=? AND upstream IS NULL AND (state='retry' OR (state='new' AND started<? AND last_poll<?))",
        now,
        key,
        now - 50000,
        now - 50000,
      ).run()
      if (!lock.meta.changes) return delay()
    }
    try {
      if (!(await slot('uploads', 30))) throw { retry: 6 }
      const form = new FormData()
      form.append(
        'file',
        new Blob([person], { type }),
        type === 'image/jpeg' ? 'photo.jpg' : 'photo.png',
      )
      const uploaded = await api('/images', { method: 'POST', body: form })
      if (!uploaded.id) throw Error()
      const body = { personImageId: uploaded.id, title: item.title, consent: true }
      if (accessory) {
        if (!(await slot('uploads', 30))) throw { retry: 6 }
        const asset = new FormData()
        asset.append(
          'file',
          new Blob([extraBytes], { type: extraType }),
          extraType === 'image/png' ? 'piece.png' : 'piece.jpg',
        )
        const garment = await api('/images', { method: 'POST', body: asset })
        if (!garment.id) throw Error()
        body.garmentImageId = garment.id
      } else {
        body.garmentImageUrl =
          (env.CATALOG_ORIGIN || 'https://nep-one-change.doubledrum16.chatgpt.site') + item.image
      }
      if (!(await slot('starts', 12))) throw { retry: 6 }
      const r = await api('/tryons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify(body),
      })
      if (!r.id) throw Error()
      await sql(
        "UPDATE jobs SET upstream=?,state='pending' WHERE key=? AND sid=?",
        r.id,
        key,
        sid,
      ).run()
      return json({ key })
    } catch (e) {
      await sql(
        'UPDATE jobs SET state=? WHERE key=? AND sid=?',
        e.retry || !e.status ? 'retry' : 'failed',
        key,
        sid,
      ).run()
      if (e.retry) return delay(e.retry)
      return error(e.code || 'NETWORK', e.status || 503)
    }
  }
  if (path === 'poll') {
    const key = request.headers.get('x-job')
    if (!isJob(key)) return error('INVALID_JOB')
    const job = await sql('SELECT * FROM jobs WHERE key=? AND sid=?', key, sid).first()
    if (!job?.upstream) return error('EXPIRED', 404)
    const lock = await sql(
      'UPDATE jobs SET last_poll=? WHERE key=? AND last_poll<?',
      now,
      key,
      now - 2350,
    ).run()
    if (!lock.meta.changes || !(await slot('polls', 55))) return delay()
    const data = await api('/tryons/' + encodeURIComponent(job.upstream))
    if (data.status === 'failed') {
      await sql("UPDATE jobs SET upstream=NULL, state='failed' WHERE key=? AND sid=?", key, sid).run()
      return error('REJECTED', 422)
    }
    if (data.status !== 'success') return delay()
    if (typeof data.resultUrl !== 'string' || !data.resultUrl.startsWith('https://'))
      return error('NO_RESULT', 502)
    // workerd only implements redirect manual and follow. Never forward API credentials here.
    let r
    try {
      r = await send(data.resultUrl, { redirect: 'manual', signal: AbortSignal.timeout(22000) })
    } catch {
      return error('RESULT_DOWNLOAD', 503)
    }
    if (r.status === 429 || r.status >= 500)
      return delay(Math.max(3, Number(r.headers.get('retry-after')) || 3))
    if (r.status === 403 || r.status === 404 || r.status === 410) return error('EXPIRED', 410)
    const mime = r.headers.get('content-type')?.split(';')[0]?.trim()?.toLowerCase()
    if (r.status !== 200 || !r.body || !['image/jpeg', 'image/png', 'image/webp'].includes(mime))
      return error('NO_RESULT', 502)
    // Forward original bytes and embedded AI label. Never disclose the signed URL.
    await sql(
      "UPDATE jobs SET state='success' WHERE key=? AND sid=? AND upstream IS NOT NULL",
      key,
      sid,
    ).run()
    return new Response(r.body, {
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
  return error('MISSING', 404)
}
export async function safeHandle(r, env) {
  try {
    return await handle(r, env)
  } catch (e) {
    return e.retry ? delay(e.retry) : error(e.code || 'NETWORK', e.status || 503)
  }
}
