import { chromium, webkit } from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
const p = await ctx.newPage()
p.setDefaultTimeout(6000)
const folder = 'work/choice' + (process.env.WEBKIT ? '-wk' : '')
fs.mkdirSync(folder, { recursive: true })
const d = p.locator('dialog[open]')
const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
const shot = async (name) => {
  await p.waitForTimeout(380)
  await p.screenshot({ path: folder + '/' + name + '.jpg', quality: 91 })
  const x = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  assert.deepEqual(
    x.violations.map((v) => v.id),
    [],
  )
}
try {
  await ctx.route('**/api/start', (r) => r.abort())
  await p.goto((process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0] + '#studio', {
    waitUntil: 'networkidle',
    timeout: 30000,
  })
  await click('Shopping list')
  await click('What if I skip this?', d)
  await d
    .locator('.whyBuy')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shot('backup')
  await click('Use this backup', d)
  assert.doesNotMatch(await p.locator('.pieces').innerText(), /Pleated wide-leg/)
  await click('Undo plan change')
  assert.match(await p.locator('.pieces').innerText(), /Pleated wide-leg/)
  await click('Edit plan')
  await d.locator('input[type=number]').fill('900000')
  await d.locator('.strategy').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shot('repeat')
  await click('Wear it twice', d)
  assert.match(await p.locator('.planCost').innerText(), /870.000/)
  await click('Undo plan change')
  assert.match(await p.locator('.planCost').innerText(), /1.905.000/)
  await click('Compare')
  await d.locator('.strategy summary').click()
  await d
    .locator('.strategyRow')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await shot('rules')
  await click('Close', d)
  await click('Edit plan')
  await d.locator('input[type=number]').fill('1700000')
  await click('Fit unconfirmed · Add measurements', d)
  await d.locator('input[placeholder=cm]').first().waitFor()
  console.log('PASS backup, undo, repeat, explicit budget choice, rule details, fit recovery')
} catch (e) {
  console.log(e.message.slice(0, 400), (await p.locator('body').innerText()).slice(-560))
  process.exitCode = 1
} finally {
  await browser.close()
}
