import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { readFileSync } from 'node:fs'
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
})
const origin = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const d = p.locator('dialog[open]'),
  ops = [],
  errs = []
let available = 1
p.on('pageerror', (e) => errs.push(e.message))
try {
  p.setDefaultTimeout(8500)
  await p.route('**/api/**', (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname
    if (path === '/api/mode')
      return r.fulfill({ json: { live: true, available, sessionRemaining: 6 } })
    ops.push(path)
    if (path === '/api/start') {
      available = 0
      return r.fulfill({ status: 409, json: { code: 'BILLING_UNKNOWN' } })
    }
    if (path === '/api/reconcile') {
      if (
        req.postData() ||
        req.headers()['x-replay'] !== 'same-request' ||
        req.headers()['x-consent'] !== 'adult-rights-review90'
      )
        errs.push('unconfirmed replay')
      return r.fulfill({ json: { key: 'mock-accepted' } })
    }
    if (path === '/api/poll')
      return r.fulfill({ contentType: 'image/jpeg', body: readFileSync('public/img/b1.jpg') })
    return r.fulfill({ json: { released: true } })
  })
  await p.goto(origin, { waitUntil: 'networkidle', timeout: 30000 })
  await p.locator('.quickTry').first().click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.locator('.guidance img').waitFor()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try this item/ }).click()
  const again = d.locator('button.reconcile')
  await again.waitFor()
  assert.ok(await again.isDisabled())
  assert.equal(ops.includes('/api/reconcile'), false)
  await d.locator('.receipt input[type=checkbox]').check()
  await again.click()
  await d.getByText('Download outfit', { exact: true }).waitFor()
  assert.deepEqual(
    ops.filter((path) => path !== '/api/release'),
    ['/api/start', '/api/reconcile', '/api/poll'],
  )
  assert.deepEqual(errs, [])
  console.log('PASS interrupted submission, explicit consent, exact receipt, no second photo upload')
} finally {
  await browser.close()
}
