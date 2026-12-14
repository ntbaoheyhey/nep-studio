import { stepId, prefix, addOnForm } from './layers.mjs'
import { exposure, photoError } from './validate.mjs'
export async function resize(file, person) {
  if (!file || file.size > 4000000 || !['image/jpeg', 'image/png'].includes(file.type))
    throw Error('INVALID_IMAGE')
  const img = await createImageBitmap(file).catch(() => null)
  if (!img) throw Error('INVALID_IMAGE')
  const { width: w, height: h } = img
  if (photoError(file.type, file.size, w, h, person)) throw Error('INVALID_IMAGE')
  const canvas = document.createElement('canvas'),
    scale = Math.min(1, (person ? 1600 : 1100) / Math.max(w, h))
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  if (!person) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const x = c.getContext('2d')
    x.drawImage(img, 0, 0, 64, 64)
    if (exposure(x.getImageData(0, 0, 64, 64).data)) throw Error('BACKGROUND')
  }
  img.close()
  const b = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9))
  if (!b || b.size > (person ? 4000000 : 1200000)) throw Error('INVALID_IMAGE')
  return b
}
export const post = (path, data, headers = {}, signal) =>
  fetch('/api/' + path, { method: 'POST', body: data, headers: { 'x-nep': '1', ...headers }, signal })
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export async function runLayer(
  file,
  id,
  code,
  signal,
  progress,
  call = post,
  pause = sleep,
  approval = null,
  recovery = null,
) {
  const accessory = typeof id !== 'string'
  let job = recovery?.job || '',
    retry = 0,
    start = Date.now()
  while (Date.now() - start < 180000) {
    signal.throwIfAborted()
    let r
    try {
      r = job
        ? await call(
            'poll',
            null,
            typeof job === 'string' ? { 'x-job': job } : { 'x-chain': JSON.stringify(job) },
            signal,
          )
        : await call(
            'start',
            accessory ? addOnForm(file, id) : file,
            {
              'x-item': accessory ? (id.personal ? 'wardrobe' : 'accessory') : id,
              ...(recovery?.chain ? { 'x-chain': JSON.stringify(recovery.chain) } : {}),
              ...(approval ? { 'x-outfit': JSON.stringify(approval) } : {}),
              ...(recovery?.retryAfter ? { 'x-retry-refunded': recovery.retryAfter } : {}),
              'x-consent': 'adult-rights-review90',
              'x-judge': code,
            },
            signal,
          )
    } catch (e) {
      if (signal.aborted || retry++ >= 2) throw Error('NETWORK')
      await pause(2000 * retry)
      continue
    }
    if (r.ok && r.headers.get('content-type')?.startsWith('image/')) {
      try {
        const b = await r.blob()
        if (!b.size) throw Error('NO_RESULT')
        return b
      } catch {
        if (retry++ >= 2) throw Error('RESULT_DOWNLOAD')
        await pause(3000)
        continue
      }
    }
    const d = await r.json().catch(() => ({}))
    if (!r.ok) {
      if ((r.status === 429 || r.status >= 500) && retry++ < 3) {
        progress(true)
        await pause(
          Math.max(3000, Number(r.headers.get('retry-after') || 0) * 1000, 2 ** retry * 1000),
        )
        continue
      }
      const error = Error(d.code || 'UNAVAILABLE')
      if (typeof d.refundKey === 'string' && /^[0-9a-f]{64}$/.test(d.refundKey))
        error.refundKey = d.refundKey
      throw error
    }
    if (!job && d.key) {
      job = d.key
      if (!signal.aborted) recovery?.accepted(job)
    }
    progress(!job || d.retry > 3)
    await pause(1000 * Math.min(180, Math.max(2.6, d.retry || 2.6)))
  }
  throw Error('TIMEOUT')
}
// These handles live only in the active tab. A known step can only poll, never start anew.
export async function trackedLayer(
  pending,
  prefixKey,
  file,
  item,
  code,
  signal,
  update,
  approval,
  call,
  pause,
  chain = null,
  retryAfter = null,
) {
  const job = pending.get(prefixKey)
  if (chain && !job) pending.set(prefixKey, chain)
  try {
    const blob = await runLayer(file, item, code, signal, update, call, pause, approval, {
      job,
      chain,
      retryAfter,
      accepted: (key) => pending.set(prefixKey, key),
    })
    if (!signal.aborted) pending.delete(prefixKey)
    return blob
  } catch (error) {
    if (
      error.refundKey ||
      ['EXPIRED', 'INVALID_JOB', 'REJECTED'].includes(error.message) ||
      (typeof pending.get(prefixKey) === 'object' &&
        !signal.aborted &&
        ![
          'BILLING_UNKNOWN',
          'NETWORK',
          'TIMEOUT',
          'UNAVAILABLE',
          'RESULT_DOWNLOAD',
          'NO_RESULT',
        ].includes(error.message))
    )
      pending.delete(prefixKey)
    throw error
  }
}
export async function mockLayer(file, id, code, signal, progress) {
  signal.throwIfAborted()
  progress(false)
  await sleep(350)
  return file
}
// One run owns a snapshot of the queue. A second click cannot start it again.
// The cache belongs to one selected photo. Only complete ordered prefixes are reused.
export async function sequence(
  steps,
  file,
  cache,
  code,
  signal,
  progress,
  provider = runLayer,
  options = {},
) {
  if (!file || !steps.length) throw Error('INVALID_IMAGE')
  const queue = steps.slice()
  for (const [i, item] of queue.entries()) {
    signal.throwIfAborted()
    const key = prefix(queue, i + 1),
      id = stepId(item),
      started = Date.now()
    const reused = !!cache[key]?.file
    const show = (waiting) => progress({ i, id, key, waiting, reused, total: queue.length })
    show(false)
    if (!reused) {
      const prepared = options.prepare ? await options.prepare(file, i) : file
      signal.throwIfAborted()
      const blob = await provider(prepared, item, code, signal, show)
      signal.throwIfAborted()
      if (!blob?.size) throw Error('NO_RESULT')
      cache[key] = { file: blob, src: URL.createObjectURL(blob), ms: Date.now() - started }
    }
    file = cache[key].file
    progress({ i, id, done: true, key, ms: cache[key].ms, reused, total: queue.length })
    if (!reused && i + 1 < queue.length) {
      if (options.shouldStop?.()) return null
      if (options.review && !(await options.review(i))) return null
    }
  }
  return cache[prefix(queue, queue.length)].src
}
// Keep the original result byte-for-byte for display and download. Convert only the copy
// used for the next input if the provider returned WebP or exceeded the input limit.
export async function nextInput(file, i) {
  if (!i || (['image/jpeg', 'image/png'].includes(file.type) && file.size <= 4000000)) return file
  if (file.size > 16000000) throw Error('INVALID_IMAGE')
  const img = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas'),
      scale = Math.min(1, 1600 / Math.max(img.width, img.height))
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const b = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.93))
    if (!b || b.size > 4000000) throw Error('INVALID_IMAGE')
    return b
  } finally {
    img.close()
  }
}
