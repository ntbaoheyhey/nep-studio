// Real page + app handler + isolated in-memory SQLite. Only the upstream renderer is a fixture.
import { chromium, webkit } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { handle } from '../lib/provider.mjs'
import assert from 'node:assert/strict'
const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const origin = new URL(base).origin
const db = new DatabaseSync(':memory:')
for (const f of readdirSync('drizzle')
  .filter((x) => x.endsWith('.sql'))
  .sort())
  db.exec(readFileSync('drizzle/' + f, 'utf8'))
const DB = {
  prepare(text) {
    const stmt = db.prepare(text)
    return {
      bind(...values) {
        return {
          first: async (col) => (col ? stmt.get(...values)?.[col] : stmt.get(...values)),
          run: async () => ({ meta: stmt.run(...values) }),
        }
      },
    }
  },
}
const env = { DB, CLOTHSY_API_KEY: 'mock', PUBLIC_LAYERS: 2 }
const ctxBrowser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome' })
const p = await ctxBrowser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
  reducedMotion: 'reduce',
})
const sid = crypto.randomUUID(),
  starts = [],
  errors = []
let interruptUpload = false,
  rejectTop = false,
  bottomFile = 'b1',
  lastBody = null,
  uploads = 0,
  topReady = false,
  polls = 0
const renderer = async (url, opts) => {
  if (url.endsWith('/images')) {
    if (interruptUpload && starts.length === 1)
      return Response.json({ code: 'UNAVAILABLE' }, { status: 503 })
    lastBody = Buffer.from(await opts.body.get('file').arrayBuffer())
    return Response.json({ id: 'test-image-' + ++uploads })
  }
  if (url.endsWith('/tryons')) {
    const item = JSON.parse(opts.body).garmentImageUrl.split('/').pop().split('.')[0]
    starts.push(item)
    return Response.json({ id: item })
  }
  if (url.endsWith('/tryons/t1') || url.endsWith('/tryons/b1')) {
    polls++
    if (rejectTop && url.endsWith('/t1')) return Response.json({ status: 'failed' })
    const id = url.split('/').pop()
    return Response.json({ status: 'success', resultUrl: 'https://example.invalid/' + id })
  }
  if (url.startsWith('https://example.invalid/')) {
    const id = url.split('/').pop()
    if (id === 't1' && !topReady) return new Response('pending', { status: 409 })
    return new Response(readFileSync('public/img/' + (id === 'b1' ? bottomFile : id) + '.jpg'), {
      headers: { 'content-type': 'image/jpeg' },
    })
  }
  throw Error('Unexpected fixture operation')
}
const d = p.locator('dialog[open]')
try {
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/api/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    try {
      assert.equal(url.origin, origin)
      const headers = new Headers(req.headers())
      headers.set('cookie', 'nep_sid=' + sid)
      if (req.method() === 'POST') headers.set('origin', origin)
      const response = await handle(
        new Request(url, { method: req.method(), headers, body: req.postDataBuffer() || undefined }),
        env,
        renderer,
      )
      const h = Object.fromEntries(response.headers)
      delete h['set-cookie']
      await route.fulfill({
        status: response.status,
        headers: h,
        body: Buffer.from(await response.arrayBuffer()),
      })
    } catch (e) {
      errors.push(e.message)
      await route.abort()
    }
  })
  // WebKit may not expose Blob bodies to Playwright interception. Supply
  // the exact bytes to fetch as an ArrayBuffer, never a substitute image.
  if (process.env.WEBKIT)
    await p.addInitScript(() => {
      const send = window.fetch.bind(window)
      window.fetch = async (url, init) => {
        if (typeof url === 'string' && url === '/api/start' && init?.body instanceof Blob) {
          const headers = new Headers(init.headers)
          headers.set('Content-Type', init.body.type)
          return send(url, { ...init, headers, body: await init.body.arrayBuffer() })
        }
        return send(url, init)
      }
    })
  await p.goto(base + '#studio', { waitUntil: 'networkidle', timeout: 35000 })
  await p.locator('.call button.primary').click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.locator('.guidance img').waitFor()
  await d.locator('.keepReceipt').click()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try full outfit/ }).click()
  await p.waitForFunction(
    () => JSON.parse(sessionStorage.getItem('nep:receipt-v1') || '[]').length === 2,
    null,
    { timeout: 21000 },
  )
  await d.locator('.progress').waitFor()
  for (let i = 0; i < 100 && starts.length < 2; i++) await p.waitForTimeout(65)
  assert.deepEqual(starts, ['b1', 't1'])
  assert.equal(db.prepare("select count(*) n from jobs where pool='public'").get().n, 2)
  topReady = true
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await d.locator('.resumePreview').waitFor()
  assert.equal(await d.locator('option').count(), 2)
  assert.equal(await d.locator('img').count(), 0)
  const before = polls
  await d.locator('.resumePreview button.primary').click()
  const download = d.locator('a[download]')
  await download.waitFor({ timeout: 20000 })
  assert.ok(polls > before)
  const data = await download.evaluate(async (e) =>
    Array.from(new Uint8Array(await (await fetch(e.href)).arrayBuffer())),
  )
  assert.ok(readFileSync('public/img/t1.jpg').equals(Buffer.from(data)))
  assert.equal(uploads, 2)
  assert.deepEqual(starts, ['b1', 't1'])
  assert.equal(
    await p.evaluate(() => JSON.parse(sessionStorage.getItem('nep:receipt-v1'))[0].index),
    1,
  )
  await d.locator('.resumePreview summary').click()
  await d.locator('.resumePreview .danger').click()
  await p.waitForFunction(() => !sessionStorage.getItem('nep:receipt-v1'))
  for (
    let i = 0;
    i < 70 && db.prepare('select count(*) n from jobs where upstream is not null').get().n;
    i++
  )
    await p.waitForTimeout(45)
  assert.equal(db.prepare('select count(*) n from jobs where upstream is not null').get().n, 0)
  assert.equal(db.prepare("select count(*) n from jobs where pool='public'").get().n, 2)
  // Independent fixture. Reload after the first acceptance, before polling or sending the top.
  db.exec('DELETE FROM jobs;DELETE FROM outfit_limits;DELETE FROM usage_tick')
  bottomFile = 'b4'
  starts.length = 0
  uploads = 0
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await p.locator('.call button.primary').click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.locator('.guidance img').waitFor()
  await d.locator('.keepReceipt').click()
  await d.locator('.reviewEach').click()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try full outfit/ }).click()
  for (let i = 0; i < 80 && starts.length === 0; i++) await p.waitForTimeout(50)
  assert.deepEqual(starts, ['b1'])
  assert.equal(db.prepare("select count(*) n from jobs where state='held'").get().n, 1)
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await d.locator('.releaseUnused').click()
  await d.locator('.cancelled').waitFor()
  assert.equal(db.prepare("select count(*) n from jobs where state='held'").get().n, 0)
  assert.equal(db.prepare("select count(*) n from jobs where pool='public'").get().n, 1)
  await d.locator('.resumePreview button.primary').click()
  await d.locator('a[download]').waitFor()
  assert.deepEqual(starts, ['b1'])
  assert.equal(uploads, 1)
  const secondImage = await d
    .locator('a[download]')
    .evaluate(async (e) => Array.from(new Uint8Array(await (await fetch(e.href)).arrayBuffer())))
  assert.ok(readFileSync('public/img/b4.jpg').equals(Buffer.from(secondImage)))
  await d.locator('.resumeRest').click()
  const consent = d.locator('.consent input')
  await consent.waitFor()
  assert.equal(await consent.isChecked(), false)
  assert.equal(await d.locator('.progress .flex').count(), 1)
  assert.match(await d.locator('.progress').innerText(), /Ribbed knit tank/)
  assert.equal(await d.locator('button.primary.wide').last().isDisabled(), true)
  await p.screenshot({
    path: 'work/decisions/' + (process.env.WEBKIT ? 'wk' : 'ch') + '-suffix.jpg',
    quality: 92,
  })
  await consent.check()
  await d.locator('button.primary.wide').last().click()
  await d.locator('a[download^=nep-clothsy]').waitFor({ timeout: 17000 })
  assert.equal(uploads, 2)
  assert.deepEqual(starts, ['b1', 't1'])
  assert.ok(readFileSync('public/img/b4.jpg').equals(lastBody))
  assert.equal(db.prepare("select count(*) n from jobs where pool='public'").get().n, 2)
  console.log(
    'PASS verified receipt resumes only the top using exact recovered pixels after renewed consent with one remaining credit',
  )
  console.log(
    'PASS interrupted first step, one unstarted hold explicitly released on reload, original step still retrievable',
  )
  // New fixture: a confirmed failed second job must not invalidate the first receipt.
  db.exec('DELETE FROM jobs;DELETE FROM outfit_limits;DELETE FROM usage_tick')
  starts.length = 0
  uploads = 0
  rejectTop = true
  await p.evaluate(() => sessionStorage.removeItem('nep:receipt-v1'))
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await p.locator('.call button.primary').click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.locator('.guidance img').waitFor()
  await d.locator('.keepReceipt').click()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try full outfit/ }).click()
  await d.locator('.refundAction').waitFor({ timeout: 18000 })
  assert.deepEqual(starts, ['b1', 't1'])
  rejectTop = false
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await d.locator('.resumePreview button.primary').click()
  await d.locator('.previousStep').click()
  await d.locator('.releaseUnused').click()
  await d.locator('.cancelled').waitFor()
  await d.locator('.resumePreview button.primary').click()
  await d.locator('.resumeRest').click()
  await d.locator('.consent:not(.refundAction) input').check()
  const launch = d.locator('button.primary.wide').last()
  assert.equal(await launch.isDisabled(), true)
  await d.locator('.refundAction input').check()
  await launch.click()
  await d.locator('a[download^=nep-clothsy]').waitFor({ timeout: 16000 })
  assert.deepEqual(starts, ['b1', 't1', 't1'])
  assert.equal(db.prepare("select count(*) n from jobs where pool='public'").get().n, 2)
  assert.equal(db.prepare("select count(*) n from jobs where pool='refunded'").get().n, 1)
  console.log(
    'PASS failed top after a completed bottom, reload, renewed permission, one replacement top, no duplicate bottom',
  )
  // Interrupt after an upload rejection but before provider creation.
  db.exec('DELETE FROM jobs;DELETE FROM outfit_limits;DELETE FROM usage_tick')
  starts.length = 0
  uploads = 0
  interruptUpload = true
  await p.evaluate(() => sessionStorage.removeItem('nep:receipt-v1'))
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await p.locator('.call button.primary').click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.locator('.guidance img').waitFor()
  await d.locator('.keepReceipt').click()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try full outfit/ }).click()
  for (
    let n = 0;
    n < 150 && !db.prepare("select count(*) n from jobs where state='preflight_retry'").get().n;
    n++
  )
    await p.waitForTimeout(60)
  assert.equal(db.prepare("select count(*) n from jobs where state='preflight_retry'").get().n, 1)
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  interruptUpload = false
  await d.locator('.resumePreview select').selectOption('1')
  await d.locator('.releaseUnused').click()
  await d.locator('.cancelled').waitFor()
  assert.equal(
    db.prepare("select count(*) n from outfit_limits where item_hash='not-dispatched'").get().n,
    1,
  )
  await d.locator('.resumePreview button.primary').click()
  await d.locator('.resumeRest').click()
  assert.deepEqual(starts, ['b1'])
  assert.ok(await d.locator('button.primary.wide').last().isDisabled())
  await d.locator('.consent input').check()
  await d.locator('button.primary.wide').last().click()
  await d.locator('a[download^=nep-clothsy]').waitFor({ timeout: 16000 })
  assert.deepEqual(starts, ['b1', 't1'])
  console.log(
    'PASS unsent top after upload interruption, cancelled binding and resumed once with consent, no second bottom',
  )
  // No receipt: the browser can still cancel unused capacity, without a handle to any image.
  db.exec('DELETE FROM jobs;DELETE FROM outfit_limits;DELETE FROM usage_tick')
  starts.length = 0
  await p.evaluate(() => sessionStorage.removeItem('nep:receipt-v1'))
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await p.locator('.call button.primary').click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.locator('.guidance img').waitFor()
  await d.locator('.reviewEach').click()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try full outfit/ }).click()
  for (let i = 0; i < 100 && starts.length === 0; i++) await p.waitForTimeout(50)
  assert.deepEqual(starts, ['b1'])
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  assert.equal(await d.count(), 0)
  await p.locator('.call button.primary').click()
  await d.locator('.releaseHolds summary').click()
  await d.locator('.releaseHolds button').click()
  await d.getByText('Unstarted steps cancelled · 1').waitFor()
  assert.equal(db.prepare("select count(*) n from jobs where state='held'").get().n, 0)
  assert.equal(
    db.prepare("select count(*) n from jobs where pool='public' and upstream is not null").get().n,
    1,
  )
  assert.deepEqual(starts, ['b1'])
  console.log(
    'PASS no receipt after acceptance, explicit session release clears only the unused place and keeps the submitted step',
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS browser + handler + SQLite, reload after b1 then t1 accepted with 0 public places, original t1 bytes recovered, exactly two mocked uploads and creates, unlink preserves spend',
  )
} finally {
  await ctxBrowser.close()
  db.close()
}
