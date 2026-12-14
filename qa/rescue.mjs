import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome' })
const folder = 'work/rescue' + (process.env.WEBKIT ? '-wk' : '')
fs.mkdirSync(folder, { recursive: true })
try {
  for (let [width, height] of [
    [360, 740],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      isMobile: width < 760,
      hasTouch: true,
      deviceScaleFactor: width < 760 ? 2 : 1,
    })
    const p = await ctx.newPage()
    p.setDefaultTimeout(6000)
    let errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await ctx.route('**/api/start', (r) => {
      errors.push('charge attempted')
      return r.abort()
    })
    const d = p.locator('dialog[open]')
    const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
    const capture = async (name) => {
      await p.waitForTimeout(300)
      assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
      await p.screenshot({ path: folder + '/' + name + width + '.jpg', quality: 90 })
    }
    await p.goto((process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0] + '#studio', {
      waitUntil: 'networkidle',
      timeout: 35000,
    })
    const price = await p.locator('.planCost').boundingBox(),
      cta = await p.locator('.call').boundingBox()
    assert.ok(price.y + price.height <= cta.y && price.y + price.height < height)
    assert.match(await p.locator('.planCost').innerText(), /865.000/)
    await click('Edit plan')
    await d.locator('input[type=number]').fill('1700000')
    await d.locator('.repair').scrollIntoViewIfNeeded()
    await d.locator('.content').evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
    await capture('budget')
    assert.match(await d.locator('.repair').innerText(), /1.615.000/)
    assert.match(await d.locator('.repair').innerText(), /85.000/)
    assert.equal(await d.getByRole('button', { name: 'Use this plan' }).count(), 0)
    await click('Apply one swap', d)
    assert.match(await p.locator('.planCost').innerText(), /1.615.000/)
    await click('Nếp')
    await click('Find my size')
    for (let [i, value] of ['81', '64', '92'].entries())
      await d.locator('input[type=number]').nth(i).fill(value)
    await click('Save my fit', d)
    await d.locator('.repair').scrollIntoViewIfNeeded()
    await d.locator('.repair').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await capture('size')
    assert.match(await d.locator('.repair').innerText(), /Tailored trousers/i)
    if (width === 390) {
      const report = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
      assert.deepEqual(
        report.violations.map((v) => v.id),
        [],
      )
    }
    await click('Apply one swap', d)
    assert.match(await p.locator('.pieces').innerText(), /Tailored trousers/i)
    await click('Dinner')
    assert.match(await p.locator('.pieces').innerText(), /Tailored trousers/i)
    await click('Compare')
    await capture('compare')
    await p.keyboard.press('Escape')
    await d.waitFor({ state: 'hidden' })
    await click('Find my size')
    await d.locator('input[type=number]').first().fill('186')
    assert.equal(await d.getByText('Apply one swap').count(), 0)
    assert.match(await d.locator('.repair').innerText(), /No matching plan/)
    await click('Clear', d)
    await click('Close', d)
    assert.deepEqual(errors, [])
    console.log('PASS recovery, no-match and price', width)
    await ctx.close()
  }
} finally {
  await browser.close()
}
