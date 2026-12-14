import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const url = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const img = readFileSync('public/img/b1.jpg')
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: 'en-US',
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
const p = await ctx.newPage(),
  d = p.locator('dialog[open]'),
  calls = [],
  errors = []
const button = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const shot = async (name) =>
  p.screenshot({ path: 'work/decisions/' + (wk ? 'wk-' : 'ch-') + name + '.jpg', quality: 94 })
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(6600)
const close = () => button('Close', d).click()
try {
  await ctx.addInitScript(() => {
    if (location.pathname !== '/' || window.top !== window) return
    localStorage.setItem('nep:profile', JSON.stringify({ chest: '86', waist: '68', hips: '92' }))
  })
  await ctx.route('**/api/**', (r) => {
    const api = new URL(r.request().url()).pathname
    if (api === '/api/mode')
      return r.fulfill({ json: { live: true, available: 6, sessionRemaining: 6 } })
    if (api === '/api/start') {
      const h = r.request().headers()
      calls.push([h['x-item'], JSON.parse(h['x-chain']).index, h['x-consent']])
      return r.fulfill({ contentType: 'image/jpeg', body: img })
    }
    if (api !== '/api/release') errors.push(api)
    return r.fulfill({ json: { released: true } })
  })
  await p.goto(url + '#product/t1', { waitUntil: 'networkidle', timeout: 33000 })
  await button('XS').click()
  assert.ok(await p.locator('.addLine').isDisabled())
  assert.ok(/XS/.test(await p.locator('.purchaseGuard').innerText()))
  await p.locator('.purchaseGuard').evaluate((x) => x.scrollIntoView({ block: 'center' }))
  await shot('fitGuard')
  await p.locator('.purchaseGuard input').check()
  await p.locator('.addLine').click()
  await button('Increase quantity', d).click()
  const destination = new URL(await d.locator('.bagRow a').getAttribute('href'), url)
  assert.equal(destination.searchParams.get('qty'), '2')
  assert.equal(destination.searchParams.get('size'), 'XS')
  const tab = await ctx.newPage()
  await tab.goto(destination.href, { waitUntil: 'domcontentloaded' })
  assert.match(await tab.locator('body').innerText(), /2 × 390.000/)
  assert.match(await tab.locator('body').innerText(), /780.000/)
  await tab.close()
  await close()
  await button('M').click()
  await p.locator('nav [data-section=studio]').click()
  await p.locator('.studio').waitFor()
  await button('Try on me').click()
  await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
  await d.getByText(/Change photo/).waitFor()
  await d.locator('.reviewEach').click()
  await d.locator('.consent input').check()
  await d.getByRole('button', { name: /Try full outfit/ }).click()
  await d.locator('.stepReview').waitFor()
  await p.waitForTimeout(1150)
  assert.deepEqual(calls, [['b1', 0, 'adult-rights-review90']])
  await button('Approve next step', d).click()
  await d.getByText('Download outfit', { exact: true }).waitFor()
  assert.deepEqual(calls, [
    ['b1', 0, 'adult-rights-review90'],
    ['t1', 1, 'adult-rights-review90'],
  ])
  await close()
  await button('Shopping list').click()
  await d.locator('.fit .chip').first().click()
  await close()
  await button('Edit plan').click()
  await d.locator('input[type=number]').first().fill('850000')
  await button('Use this plan', d).click()
  await button('Shopping list').click()
  const owned = d.locator('.fit .chip[aria-pressed=true]').first()
  await owned.click()
  await d.locator('.purchaseGuard').waitFor()
  assert.ok(await d.locator('.transferBag').isDisabled())
  assert.match(await d.locator('.purchaseGuard').innerText(), /Over budget by/)
  await d.locator('.purchaseGuard').evaluate((x) => x.scrollIntoView({ block: 'center' }))
  await shot('budgetGuard')
  await d.locator('.purchaseGuard input').check()
  assert.ok(await d.locator('.transferBag').isEnabled())
  assert.deepEqual(errors, [])
  console.log(
    'PASS explicit size and budget exceptions, quantity transfer, no automatic second call before approval',
    calls.map((x) => x[0]),
  )
} catch (e) {
  console.log(e.message.slice(0, 340), (await p.locator('body').innerText()).slice(-366))
  await shot('guard-error')
  throw e
} finally {
  await browser.close()
}
