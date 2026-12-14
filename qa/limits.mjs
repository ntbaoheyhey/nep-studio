import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  locale: 'en-US',
  reducedMotion: 'reduce',
})
const p = await ctx.newPage()
const d = p.locator('dialog[open]'),
  errors = []
p.setDefaultTimeout(5800)
p.on('pageerror', (e) => errors.push(e.message))
let available = 0
try {
  await p.addInitScript(() => {
    if (location.pathname !== '/' || window.top !== window) return
    localStorage.setItem(
      'nep:store:bag',
      JSON.stringify([
        { sku: 't1', size: 'XS', qty: 2 },
        { sku: 'b1', size: 'XS', qty: 1 },
      ]),
    )
    localStorage.setItem('nep:profile', JSON.stringify({ chest: 86, waist: 68, hips: 92 }))
  })
  await p.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) errors.push('unexpected API operation')
    return r.fulfill({ json: { live: true, available, sessionRemaining: 6 } })
  })
  await p.goto(base + '#studio', { waitUntil: 'networkidle', timeout: 35000 })
  await p.getByRole('button', { name: 'Shopping bag', exact: true }).click()
  const boxes = d.locator('.bagCheck input')
  await boxes.first().waitFor()
  assert.equal(await boxes.count(), 2)
  await boxes.first().check()
  await boxes.nth(1).check()
  assert.equal(await d.locator('.bagRow a').count(), 2)
  const total = await d.locator('.bagTotal').innerText()
  await d.locator('.bagSize select').first().selectOption('S')
  assert.equal(await d.locator('.bagRow').count(), 2)
  assert.equal(await d.locator('.bagTotal').innerText(), total)
  assert.match(await d.locator('.bagRow a').first().getAttribute('href'), /size=S&qty=2/)
  assert.equal(await d.locator('.bagCheck input:checked').count(), 1)
  await d.locator('.sheethead button').click()
  await p.locator('.switch button').nth(1).click()
  for (available = 0; available <= 3; available++) {
    const mode = p.waitForResponse((r) => r.url().endsWith('/api/mode'))
    await p.locator('.call button.primary').click()
    await mode
    await d.locator('.previewDisclosure').waitFor()
    await p.waitForTimeout(100)
    await p.screenshot({
      path: 'work/decisions/' + (wk ? 'wk' : 'ch') + '-steps' + available + '.jpg',
      quality: 94,
    })
    if (available === 0) await d.getByRole('button', { name: 'Compare for free' }).waitFor()
    else if (available < 3) {
      await d.locator('.tryChange').click()
      assert.equal(await d.locator('.progress .flex').count(), 1)
      assert.match(await d.locator('.progress').innerText(), /Single-breasted blazer/)
      assert.equal(await d.locator('.consent input').isChecked(), false)
    } else {
      assert.equal(await d.locator('.progress .flex').count(), 3)
      assert.equal(await d.locator('.tryChange').count(), 0)
    }
    await d.locator('.sheethead button').click()
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS independent bag acknowledgments, variant replacement, 0/1/2/3 credit paths and jacket-only alternative',
  )
} finally {
  await browser.close()
}
