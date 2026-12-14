import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
const url = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
async function test(width, lang, sku) {
  const ctx = await browser.newContext({
    locale: lang === 'vi' ? 'vi-VN' : 'en-US',
    viewport: { width, height: width >= 800 ? 970 : 844 },
    reducedMotion: 'reduce',
    isMobile: width < 800,
    hasTouch: width < 800,
  })
  const p = await ctx.newPage(),
    errors = []
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) errors.push('unrequested write')
    return r.fulfill({ json: { live: true, available: 2, sessionRemaining: 6 } })
  })
  const check = async (name) => {
    await p.waitForTimeout(210)
    await p.screenshot({
      path: 'work/decisions/' + (wk ? 'wk' : 'ch') + '-' + name + width + '.jpg',
      quality: 94,
    })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  }
  try {
    await p.goto(url + '#wardrobe/' + sku, { waitUntil: 'networkidle', timeout: 32000 })
    await p.locator('.demoWardrobe').waitFor()
    await check('intro')
    await p.locator('.demoWardrobe').click()
    await p.locator('.flatCombo.trio').waitFor()
    assert.equal(await p.locator('.ownedCards article').count(), 2)
    await check('plan')
    if (sku !== 'o1') {
      const group = p.locator('.dayColumns')
      assert.equal(await group.locator('button').count(), 2)
      await group.locator('button').first().click()
      assert.equal(await p.locator('.flatCombo img').count(), 2)
      const both = await group.locator('select').evaluateAll((xs) => xs.map((x) => x.value))
      await group.locator('select').first().selectOption(both[1])
      assert.deepEqual(
        await group.locator('select').evaluateAll((xs) => xs.map((x) => x.value)),
        both.reverse(),
      )
      await group.locator('button').last().click()
      await check('shared')
      const suitability = p.locator('.suitability')
      await suitability.locator('summary').click()
      await suitability.locator('input').check()
      await p.locator('.wardrobeDay [role=alert]').waitFor()
      await suitability.locator('input').uncheck()
      await suitability.locator('summary').click()
      assert.equal(await p.locator('.flatCombo img').count(), 3)
      if (width === 390) {
        const report = await new AxeBuilder({ page: p })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze()
        assert.deepEqual(
          report.violations.map((v) => [v.id, v.nodes[0].target]),
          [],
        )
      }
    }
    await p.getByRole('button', { name: /Clear sample clothes|Bỏ đồ mẫu/ }).click()
    await p.locator('.demoWardrobe').waitFor()
    assert.equal(await p.locator('.ownedCards').count(), 0)
    assert.deepEqual(errors, [])
    console.log('PASS', lang, width, sku, 'sample, no writes, clear')
  } finally {
    await ctx.close()
  }
}
try {
  await Promise.all([test(390, 'en', 't1'), test(320, 'vi', 'b1')])
  await Promise.all([test(1366, 'en', 't1'), test(820, 'vi', 'o1')])
} finally {
  await browser.close()
}
