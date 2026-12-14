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
const refunded = (key, code = 'REJECTED', status = 422) => json({ code, refundKey: key }, status)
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
// Only explicit terminal provider failures are refundable. A timeout never releases a spent slot.
const sessionLimit = 6
const holdMs = 30 * 60 * 1000
// The provider create call can only follow a persisted 'sending' transition.
// Abandoned preflights without that transition are reclaimable after 3 minutes.
const uploadLeaseMs = 180000
const unused =
  "(state='held' AND started<=?) OR (state IN ('uploading','preflight_retry') AND MAX(started,last_poll)<=? AND upstream IS NULL)"

// Every position in a confirmed queue gets a placeholder in one conditional
// statement. Other requests and the mode endpoint see these rows immediately.
function readChain(raw) {
  if (!raw) return null
  try {
    const { run, index, count, tail } = JSON.parse(raw)
    if (
      typeof run === 'string' &&
      /^[a-f0-9-]{36}$/.test(run) &&
      Number.isInteger(count) &&
      count > 0 &&
      count <= sessionLimit &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < count
    ) {
      if (
        tail !== undefined &&
        (!Array.isArray(tail) ||
          tail.length !== count - index - 1 ||
          !tail.length ||
          !tail.every((id) => typeof id === 'string' && byId[id]?.id === id))
      )
        return false
      return { run, index, count, ...(tail ? { tail } : {}) }
    }
  } catch {}
  return false
}
// Bind a public catalogue suffix to this exact session, position and job.
// Never trust client storage as evidence of which steps remain.
const receiptBinding = (batch, chain, key) =>
  digest(JSON.stringify([batch, chain.index, key, chain.tail]))
async function book(sql, chain, batch, sid, pool, cap, key, now) {
  const { count, index } = chain,
    mark = 'hold-' + batch + '-'
  const match = () =>
    sql('SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=?', batch, index).first(
      'item_hash',
    )
  let bound = await match()
  if (bound && bound !== key) return { error: 'INVALID_PLAN' }
  if (!bound && index === 0) {
    const candidates = Array.from({ length: count }, (_, i) => mark + i)
    const rows = candidates.map(() => 'SELECT ? AS place').join(' UNION ALL ')
    // SQLite serializes the count-and-insert. No provider call happens on partial admission.
    await sql(
      `INSERT OR IGNORE INTO jobs(key,sid,pool,started,state)
      SELECT place,?,?,?,'held' FROM (${rows})
      WHERE (SELECT count(*) FROM jobs WHERE pool=?)+?<=?
        AND (SELECT count(*) FROM jobs WHERE sid=? AND pool!='refunded' AND started>?)+?<=?
        AND NOT EXISTS(SELECT 1 FROM outfit_limits WHERE run_hash=?)`,
      sid,
      pool,
      now,
      ...candidates,
      pool,
      count,
      cap,
      sid,
      now - 86400000,
      count,
      sessionLimit,
      batch,
    ).run()
  }
  if (!bound) {
    await sql(
      `INSERT OR IGNORE INTO outfit_limits(run_hash,step,plan_hash,item_hash,created)
        SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM jobs WHERE key=? AND sid=? AND pool=? AND state='held')`,
      batch,
      index,
      chain.tail ? await receiptBinding(batch, chain, key) : batch,
      key,
      now,
      mark + index,
      sid,
      pool,
    ).run()
    bound = await match()
    if (!bound) return { error: 'LIMIT' }
    if (bound !== key) return { error: 'INVALID_PLAN' }
  }
  const moved = await sql(
    "UPDATE OR IGNORE jobs SET key=?,started=?,state='uploading' WHERE key=? AND sid=? AND pool=? AND state='held'",
    key,
    now,
    mark + index,
    sid,
    pool,
  ).run()
  // A matching, previously submitted digest consumes no extra place.
  if (!moved.meta.changes)
    await sql(
      "DELETE FROM jobs WHERE key=? AND sid=? AND state='held' AND EXISTS (SELECT 1 FROM jobs WHERE key=? AND sid=?)",
      mark + index,
      sid,
      key,
      sid,
    ).run()
  return moved
}
export const reservation = `INSERT OR IGNORE INTO jobs (key,sid,pool,started,state) SELECT ?,?,?,?,'uploading' WHERE (SELECT COUNT(*) FROM jobs WHERE pool=?)<? AND (SELECT COUNT(*) FROM jobs WHERE sid=? AND pool!='refunded' AND started>?)<${sessionLimit} AND (SELECT COUNT(*) FROM jobs WHERE started>?)<12`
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
    const { used, sessionUsed, unstarted } = live
      ? await db
          .prepare(
            "SELECT COUNT(CASE WHEN pool='public' THEN 1 END) AS used, COUNT(CASE WHEN sid=? AND pool!='refunded' AND started>? THEN 1 END) AS sessionUsed,COUNT(CASE WHEN sid=? AND state='held' THEN 1 END) AS unstarted FROM jobs WHERE NOT (" +
              unused +
              ')',
          )
          .bind(sid || '', now - 86400000, sid || '', now - holdMs, now - uploadLeaseMs)
          .first()
      : { used: 0, sessionUsed: 0 }
    const generation =
      live && sid
        ? await db
            .prepare('SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=-1')
            .bind(await digest('deletion-generation|' + sid))
            .first('item_hash')
        : null
    // The public pool and a visitor's rolling limit are independent. Never return private pool details.
    const sessionRemaining = live ? Math.max(0, sessionLimit - sessionUsed) : 0
    return json(
      {
        live,
        sessionRemaining,
        ...(typeof generation === 'string' ? { generation } : {}),
        ...(unstarted ? { unstarted } : {}),
        available: live ? Math.max(0, caps(env, 'public') - used) : 0,
      },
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
  // Negative step is reserved for a random, session-scoped deletion generation.
  // Rotation never resets the session or its spending counter.
  const generationKey = await digest('deletion-generation|' + sid)
  if (path === 'erase') {
    await sql(
      "INSERT OR REPLACE INTO outfit_limits(run_hash,step,plan_hash,item_hash,created) VALUES(?,-1,'generation',?,?)",
      generationKey,
      crypto.randomUUID(),
      now,
    ).run()
    await sql(
      'DELETE FROM outfit_limits WHERE item_hash IN (SELECT key FROM jobs WHERE sid=?)',
      sid,
    ).run()
    await sql(
      "DELETE FROM jobs WHERE sid=? AND state IN ('held','preflight_retry','uploading')",
      sid,
    ).run()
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
    // Review state is assigned by the private operator adapter only.
    delete p._decision
    let a = await sql(
      "INSERT INTO submissions SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM submissions WHERE json_extract(product,'$._decision.state') IS NULL)<40",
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
    "UPDATE jobs SET upstream=NULL, sid='deleted', state='erased' WHERE started<? AND sid!='deleted' AND state NOT IN ('held','preflight_retry','uploading')",
    now - 86400000,
  ).run()
  const api = (route, opts) => requestAPI(token, route, opts, send)
  // Count individual network attempts across isolates, including retries.
  const slot = async (kind, limit, units = 1) => {
    const current = Date.now()
    await sql('DELETE FROM usage_tick WHERE time_ms<?', current - 61000).run()
    const places = units === 2 ? 'SELECT 1 UNION ALL SELECT 2' : 'SELECT 1'
    const claim = await sql(
      'INSERT INTO usage_tick SELECT ?,? FROM (' +
        places +
        ') WHERE (SELECT COUNT(*) FROM usage_tick WHERE kind=? AND time_ms>?) + ? <= ?',
      kind,
      current,
      kind,
      current - 61000,
      units,
      limit,
    ).run()
    return !!claim.meta.changes
  }
  const chain = readChain(request.headers.get('x-chain'))
  if (chain === false) return error('INVALID_PLAN')
  const batchId = chain ? await digest(['queue', sid, chain.run, chain.count].join('|')) : null
  // Retire only slots that have never reached the 'sending' transition.
  // D1 batches run in one transaction. A tombstone prevents an old receipt
  // from becoming attached to a future job with the same input digest.
  async function retireUnused(where, ...args) {
    const statements = [
      sql("UPDATE jobs SET state='abandoned' WHERE " + where, ...args),
      sql(
        "UPDATE outfit_limits SET item_hash='not-dispatched' WHERE step>=0 AND item_hash IN (SELECT key FROM jobs WHERE state='abandoned')",
      ),
      sql("DELETE FROM jobs WHERE state='abandoned'"),
    ]
    if (typeof db.batch === 'function') return db.batch(statements)
    // The isolated node:sqlite test adapter implements statement.run only.
    for (const statement of statements) await statement.run()
  }
  if (path === 'release' && !chain && request.headers.get('x-release-held') === 'this-session') {
    // Explicit cross-tab cancellation only. Never touch uploads, dispatched jobs,
    // pending results, uncertain charges or another session's holds.
    const released = await sql("DELETE FROM jobs WHERE sid=? AND state='held'", sid).run()
    return json({ released: true, places: released.meta.changes })
  }
  if (path === 'release' && chain) {
    await retireUnused(
      "sid=? AND ((state='held' AND key LIKE ?) OR (state IN ('uploading','preflight_retry') AND upstream IS NULL AND key IN (SELECT item_hash FROM outfit_limits WHERE run_hash=?)))",
      sid,
      'hold-' + batchId + '-%',
      batchId,
    )
    return json({ released: true })
  }
  if (path === 'start') {
    if (request.headers.get('x-consent') !== 'adult-rights-review90')
      return error('CONSENT_REQUIRED', 403)
    // Check the original grant before reading even a slow multipart body.
    // The first session generation is empty. An erase always rotates it.
    const consentEpoch = request.headers.get('x-generation') || ''
    const epochIsCurrent = async () => {
      const v = await sql(
        'SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=-1',
        generationKey,
      ).first('item_hash')
      return (typeof v === 'string' ? v : '') === consentEpoch
    }
    if (!(await epochIsCurrent())) return error('STALE_CONSENT', 409)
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
    // Sessions created before this upgrade retain their key until explicit erasure.
    const epoch = await sql(
      'SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=-1',
      generationKey,
    ).first('item_hash')
    if ((typeof epoch === 'string' ? epoch : '') !== consentEpoch) return error('STALE_CONSENT', 409)
    if (typeof epoch === 'string')
      await sql(
        'UPDATE outfit_limits SET created=? WHERE run_hash=? AND step=-1',
        now,
        generationKey,
      ).run()
    const owner = typeof epoch === 'string' ? sid + '|' + epoch : sid
    let key = await digest([owner, await hash(person), item.id, item.title].join('|'))
    // Failed identities remain terminal. A fresh opt-in can authorize exactly
    // one deterministic successor, never a second start for an uncertain job.
    let previous = null
    const retry = request.headers.get('x-retry-refunded')
    while (true) {
      const old = await sql('SELECT state,pool FROM jobs WHERE key=? AND sid=?', key, sid).first()
      if (old?.state !== 'failed' || old.pool !== 'refunded') {
        if (!old && previous && retry !== previous) return refunded(previous)
        if (retry && (retry !== previous || !chain || chain.index !== 0))
          return error('INVALID_PLAN', 409)
        break
      }
      previous = key
      key = await digest('after-confirmed-failure|' + previous)
    }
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
    await retireUnused(unused, now - holdMs, now - uploadLeaseMs)
    await sql(
      'DELETE FROM outfit_limits WHERE (step>=0 AND created<?) OR (step=-1 AND created<?)',
      now - 86400000,
      now - 172800000,
    ).run()
    const a = chain
      ? await book(sql, chain, batchId, sid, pool, cap, key, now)
      : await sql(reservation, key, sid, pool, now, pool, cap, sid, now - 86400000, now - 61000).run()
    if (a.error) return error(a.error, a.error === 'LIMIT' ? 402 : 409)
    const job = await sql('SELECT * FROM jobs WHERE key=? AND sid=?', key, sid).first()
    if (!job && chain) return error('LIMIT', 402)
    if (!job) {
      const full = (await sql('SELECT COUNT(*) AS n FROM jobs WHERE pool=?', pool).first('n')) >= cap
      const maxed =
        (await sql(
          "SELECT COUNT(*) AS n FROM jobs WHERE sid=? AND pool!='refunded' AND started>?",
          sid,
          now - 86400000,
        ).first('n')) >= sessionLimit
      return full || maxed ? error('LIMIT', 402) : delay(6)
    }
    // Before acknowledgement, upstream holds the exact provider JSON, including
    // opaque upload IDs. Once accepted it holds only the returned job ID.
    const replay =
      ['sending', 'uncertain', 'reconciling'].includes(job.state) && job.upstream?.startsWith('{')
        ? job.upstream
        : null
    if (job.upstream && !replay) return json({ key })
    if (job.state === 'failed')
      return job.pool === 'refunded' ? refunded(key) : error('REJECTED', 422)
    // Once a create might have reached Clothsy, a later rejected upload cannot
    // prove that the earlier attempt was unbilled. Retain this fact across isolates.
    const priorUncertain = ['new', 'sending', 'uncertain', 'reconciling', 'retry'].includes(job.state)
    if (priorUncertain && !replay) return error('BILLING_UNKNOWN', 409)
    const lease = priorUncertain ? 'reconciling' : 'uploading'
    if (!a.meta.changes) {
      const lock = await sql(
        "UPDATE jobs SET last_poll=?, state=? WHERE key=? AND state=? AND (state IN ('uncertain','retry','preflight_retry') OR (state IN ('new','uploading','sending','reconciling') AND started<? AND last_poll<?))",
        now,
        lease,
        key,
        job.state,
        now - 90000,
        now - 90000,
      ).run()
      if (!lock.meta.changes) return delay()
    }
    let sent = false,
      payload = replay
    try {
      // Admit a provider start before sending a portrait. Give the two
      // uploads for a personal item capacity in one SQLite statement.
      if (!(await slot('starts', 12))) throw { retry: 6 }
      if (!payload) {
        if (!(await slot('uploads', 30, accessory ? 2 : 1))) throw { retry: 6 }
        const form = new FormData()
        form.append(
          'file',
          new Blob([person], { type }),
          type === 'image/jpeg' ? 'photo.jpg' : 'photo.png',
        )
        if (!(await epochIsCurrent())) throw { code: 'STALE_CONSENT', status: 403 }
        const uploaded = await api('/images', { method: 'POST', body: form })
        if (!uploaded.id) throw Error()
        const body = { personImageId: uploaded.id, title: item.title, consent: true }
        if (accessory) {
          const asset = new FormData()
          asset.append(
            'file',
            new Blob([extraBytes], { type: extraType }),
            extraType === 'image/png' ? 'piece.png' : 'piece.jpg',
          )
          if (!(await epochIsCurrent())) throw { code: 'STALE_CONSENT', status: 403 }
          const garment = await api('/images', { method: 'POST', body: asset })
          if (!garment.id) throw Error()
          body.garmentImageId = garment.id
        } else {
          body.garmentImageUrl =
            (env.CATALOG_ORIGIN || 'https://nep-one-change.doubledrum16.chatgpt.site') + item.image
        }
        payload = JSON.stringify(body)
      }
      if (!(await epochIsCurrent())) throw { code: 'STALE_CONSENT', status: 403 }
      const claim = await sql(
        "UPDATE jobs SET state='sending',last_poll=?,upstream=? WHERE key=? AND sid=? AND state=? AND started=?",
        Date.now(),
        payload,
        key,
        sid,
        lease,
        job.started,
      ).run()
      if (!claim.meta.changes) return error('EXPIRED', 410)
      sent = true
      const r = await api('/tryons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: payload,
      })
      if (!r.id) throw Error()
      await sql(
        "UPDATE jobs SET upstream=?,state='pending',last_poll=0 WHERE key=? AND sid=?",
        r.id,
        key,
        sid,
      ).run()
      return json({ key })
    } catch (e) {
      const denied = [400, 401, 402, 403, 413, 422].includes(e.status)
      const unknown = priorUncertain || (sent && !denied)
      await sql(
        "UPDATE jobs SET state=?,upstream=?,pool=CASE WHEN ?=1 THEN 'refunded' ELSE pool END WHERE key=? AND sid=? AND state=? AND started=?",
        unknown ? 'uncertain' : denied ? 'failed' : 'preflight_retry',
        unknown ? payload : null,
        denied && !unknown ? 1 : 0,
        key,
        sid,
        sent ? 'sending' : lease,
        job.started,
      ).run()
      if (e.code === 'STALE_CONSENT') return error('STALE_CONSENT', 409)
      if (priorUncertain && denied) return error('BILLING_UNKNOWN', 409)
      if (denied && !unknown) return refunded(key, e.code || 'REJECTED', e.status)
      if (e.retry) return delay(e.retry)
      return error(e.code || 'NETWORK', e.status || 503)
    }
  }
  if (path === 'reconcile') {
    // Explicit opt-in only. A poll is never allowed to trigger provider creation.
    if (
      !chain ||
      request.headers.get('x-consent') !== 'adult-rights-review90' ||
      request.headers.get('x-replay') !== 'same-request'
    )
      return error('CONSENT_REQUIRED', 403)
    const key = await sql(
      'SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=?',
      batchId,
      chain.index,
    ).first('item_hash')
    if (!isJob(key)) return error('EXPIRED', 404)
    const job = await sql('SELECT * FROM jobs WHERE key=? AND sid=?', key, sid).first()
    if (!job || job.state === 'erased') return error('EXPIRED', 404)
    if (job.state === 'failed')
      return job.pool === 'refunded' ? refunded(key) : error('REJECTED', 422)
    if (['pending', 'success'].includes(job.state) && job.upstream) return json({ key })
    if (!job.upstream?.startsWith('{') || job.started < now - holdMs)
      return error('REPLAY_UNAVAILABLE', 409)
    if (!['uncertain', 'sending', 'reconciling'].includes(job.state))
      return error('BILLING_UNKNOWN', 409)
    if (!(await slot('starts', 12))) return error('BILLING_UNKNOWN', 429)
    const locked = await sql(
      "UPDATE jobs SET state='reconciling',last_poll=? WHERE sid=? AND key=? AND upstream=? AND (state='uncertain' OR (state IN ('reconciling','sending') AND last_poll<?))",
      now,
      sid,
      key,
      job.upstream,
      now - 90000,
    ).run()
    if (!locked.meta.changes) return error('BILLING_UNKNOWN', 409)
    try {
      const reply = await api('/tryons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: job.upstream,
      })
      if (!reply.id) throw Error()
      const updated = await sql(
        "UPDATE jobs SET state='pending',last_poll=0,upstream=? WHERE key=? AND sid=? AND state='reconciling' AND upstream=?",
        reply.id,
        key,
        sid,
        job.upstream,
      ).run()
      return updated.meta.changes ? json({ key }) : error('EXPIRED', 410)
    } catch {
      await sql(
        "UPDATE jobs SET state='uncertain' WHERE key=? AND sid=? AND state='reconciling' AND upstream=?",
        key,
        sid,
        job.upstream,
      ).run()
      return error('BILLING_UNKNOWN', 409)
    }
  }
  if (path === 'poll') {
    // The browser can poll using its original queue position even if every
    // start acknowledgement was lost. This branch never starts or uploads.
    const key = chain
      ? await sql(
          'SELECT item_hash FROM outfit_limits WHERE run_hash=? AND step=?',
          batchId,
          chain.index,
        ).first('item_hash')
      : request.headers.get('x-job')
    if (!isJob(key)) return error(chain ? 'EXPIRED' : 'INVALID_JOB', chain ? 404 : 400)
    const job = await sql('SELECT * FROM jobs WHERE key=? AND sid=?', key, sid).first()
    if (
      chain &&
      ['new', 'uploading', 'sending', 'reconciling'].includes(job?.state) &&
      now - Math.max(job.started, job.last_poll) < 90000
    )
      return delay(3)
    if (['new', 'sending', 'uncertain', 'reconciling', 'retry'].includes(job?.state))
      return error('BILLING_UNKNOWN', 409)
    if (job?.state === 'failed' && job.pool === 'refunded') return refunded(key)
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
      const changed = await sql(
        "UPDATE jobs SET upstream=NULL, state='failed',pool='refunded' WHERE key=? AND sid=? AND state!='success'",
        key,
        sid,
      ).run()
      return changed.meta.changes ? refunded(key) : error('NO_RESULT', 409)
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
    // Finish reading the bounded original before the final session check.
    // An erase while the provider download is pending must suppress delivery.
    const reader = r.body.getReader(),
      chunks = []
    let length = 0
    try {
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        length += value.byteLength
        if (length > 16000000) {
          await reader.cancel()
          return error('NO_RESULT', 502)
        }
        chunks.push(value)
      }
    } catch {
      return error('RESULT_DOWNLOAD', 503)
    }
    if (!length) return error('NO_RESULT', 502)
    if (chain?.tail) await retireUnused(unused, now - holdMs, now - uploadLeaseMs)
    const resumable =
      chain?.tail &&
      (await sql(
        `SELECT 1 AS ok FROM outfit_limits WHERE run_hash=? AND step=? AND item_hash=? AND plan_hash=? AND created>? AND NOT EXISTS
        (SELECT 1 FROM outfit_limits AS later LEFT JOIN jobs AS j ON j.key=later.item_hash
         WHERE later.run_hash=? AND later.step>? AND later.item_hash!='not-dispatched' AND (j.key IS NULL OR j.state!='failed' OR j.pool!='refunded'))`,
        batchId,
        chain.index,
        key,
        await receiptBinding(batchId, chain, key),
        Date.now() - holdMs,
        batchId,
        chain.index,
      ).first('ok'))
    const refund =
      resumable &&
      (await sql(
        "SELECT j.key FROM outfit_limits AS pos JOIN jobs AS j ON j.key=pos.item_hash WHERE pos.run_hash=? AND pos.step=? AND j.sid=? AND j.state='failed' AND j.pool='refunded'",
        batchId,
        chain.index + 1,
        sid,
      ).first('key'))
    const delivered = await sql(
      "UPDATE jobs SET state='success' WHERE key=? AND sid=? AND upstream=? AND state!='erased'",
      key,
      sid,
      job.upstream,
    ).run()
    if (!delivered.meta.changes) return error('EXPIRED', 410)
    return new Response(new Blob(chunks, { type: mime }), {
      headers: {
        ...(refund ? { 'X-Nep-Refunded-Step': refund } : {}),
        ...(resumable ? { 'X-Nep-Can-Resume': '1' } : {}),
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
