// Exercise interruption and resumption without transmitting any files to a service.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome' })
const fixture = readFileSync('public/img/b1.jpg')
const p = await browser.newPage({
  viewport: { width: 360, height: 740 },
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
  reducedMotion: 'reduce',
})
const trace = [],
  errors = []
let available = 2,
  sessionRemaining = 1
p.setDefaultTimeout(7000)
p.on('pageerror', (e) => errors.push(e.message))
try {
  await p.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname
    if (path === '/api/mode') return r.fulfill({ json: { live: true, available, sessionRemaining } })
    if (path === '/api/erase' || path === '/api/release') return r.fulfill({ json: { erased: true } })
    if (path === '/api/start') {
      trace.push('start ' + r.request().headers()['x-item'])
      available--
      sessionRemaining--
      return r.fulfill({ json: { key: 'mock-job-' + trace.length } })
    }
    if (path === '/api/poll') {
      trace.push('poll ' + r.request().headers()['x-job'])
      if (trace.length === 4) return r.fulfill({ status: 409, json: { code: 'NO_RESULT' } })
      return r.fulfill({ contentType: 'image/jpeg', body: fixture })
    }
    errors.push(path)
    return r.abort()
  })
  const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
  await p.goto(base + '#studio', { waitUntil: 'networkidle', timeout: 35000 })
  const d = p.locator('dialog[open]')
  const hit = (name, root = d) =>
    root
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click()
  const open = () => hit('Try on me', p)
  const consent = d.locator('input[type=checkbox]')
  await open()
  await d.getByText(/Your session has 1/).waitFor()
  const portrait = d.locator('input[aria-label="Choose photo"]')
  assert.equal(await portrait.count(), 0)
  assert.equal(await consent.count(), 0)
  await d.locator('.previewChoice button').click()
  await portrait.setInputFiles('public/img/b1.jpg')
  await d.getByText(/Change photo/).waitFor()
  await consent.check()
  await hit('Show full queue')
  assert.equal(await d.getByRole('button', { name: /Try full outfit/ }).count(), 0)
  assert.equal(await consent.count(), 0)
  assert.equal(trace.length, 0)
  await hit('Close')
  sessionRemaining = 2
  await open()
  assert.ok(!(await consent.isChecked()))
  await consent.check()
  await hit(/Try full outfit/)
  await d.getByRole('button', { name: /Retrieve result/ }).waitFor({ timeout: 20000 })
  assert.equal(available, 0)
  assert.deepEqual(trace, ['start b1', 'poll mock-job-1', 'start t1', 'poll mock-job-3'])
  await hit('Close')
  await open()
  await hit(/Retrieve result/)
  await d.getByText('Download outfit', { exact: true }).waitFor()
  assert.deepEqual(trace, [
    'start b1',
    'poll mock-job-1',
    'start t1',
    'poll mock-job-3',
    'poll mock-job-3',
  ])
  assert.equal(await d.locator('a[download^="nep-clothsy-2"]').count(), 1)
  assert.ok(
    await d.locator('img.portrait').evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth > 320
    }),
  )
  await hit('Delete photo & results')
  assert.equal(await d.locator('.portrait').count(), 0)
  assert.equal(await consent.count(), 0)
  assert.equal(await portrait.count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS consent, session limit, interrupted top, zero-slot retrieval, download and deletion',
  )
} finally {
  await browser.close()
}
