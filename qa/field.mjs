import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
const site = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
async function run(available, lang, width) {
  const ctx = await browser.newContext({
    viewport: { width, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    locale: lang === 'vi' ? 'vi-VN' : 'en-US',
  })
  const p = await ctx.newPage(),
    errors = []
  const d = p.locator('dialog[open]')
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7200)
  await ctx.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('mode')) errors.push('write')
    return r.fulfill({ json: { live: true, available, sessionRemaining: 6 } })
  })
  const snap = async (tag) => {
    const size = await p.evaluate(() => [
      innerWidth,
      document.documentElement.scrollWidth,
      document.querySelector('dialog[open] .content')?.scrollWidth || 0,
    ])
    assert.ok(Math.max(...size) === width, 'overflow ' + size)
    await p.screenshot({
      path:
        'work/decisions/' + (wk ? 'wk' : 'ch') + '-' + tag + '-' + lang + '-' + available + '.jpg',
      quality: 94,
    })
  }
  const close = () => d.locator('.sheethead button').click()
  try {
    await p.goto(site, { waitUntil: 'networkidle', timeout: 34000 })
    if (lang === 'vi') await p.locator('header .language').click()
    await p.locator('html[lang=' + lang + '] .itemGrid').waitFor()
    await snap('entry')
    if (available === 2) {
      assert.match(await p.locator('.previewNote').innerText(), /jeans? · 2/i)
      assert.match(await p.locator('.sampleActions').innerText(), /Free|Miễn phí/i)
      assert.doesNotMatch(await p.locator('.sampleEntry').innerText(), /credits|lượt/i)
    }
    await p.locator('.sampleEntry').click()
    await p.locator('.dayColumns').waitFor()
    assert.equal(await p.locator('.flatCombo img').count(), available === 2 ? 2 : 3)
    if (available === 1) await p.locator('.tryShopOnly').waitFor()
    const summary = await p.locator('.pairTotals').innerText()
    assert.match(summary, /390.000/)
    if (available === 2)
      assert.match(await p.locator('.outfitCheck > button.primary').innerText(), /2 (credits|lượt)/)
    await p.getByRole('button', { name: /Clear sample clothes|Bỏ đồ mẫu/ }).click()
    await p.locator('nav [data-section=shop]').click()
    await p.locator('.sampleEntry').waitFor()
    if (available === 0) {
      await p.locator('[data-sku=t1] .quickTry').click()
      const free = d.locator('.freePairRoute')
      await free.waitFor()
      assert.equal(
        await d
          .locator(
            '.guidance input, input[aria-label="Choose photo"], input[aria-label="Chọn ảnh"]',
          )
          .count(),
        0,
      )
      await free.click()
      await p.locator('.demoWardrobe').waitFor()
      await p.locator('nav [data-section=shop]').click()
      await p.locator('.itemGrid').waitFor()
    }
    const t = performance.now()
    await p.locator('[data-sku=t1] .quickPair:not(.quickTry)').click()
    await p.locator('.demoWardrobe').click()
    await p.locator('.dayColumns').waitFor()
    const ms = Math.round(performance.now() - t)
    assert.match(await p.locator('.dayTitle').innerText(), /390.000/)
    await p.locator('.dayColumns').evaluate((node) => node.scrollIntoView({ block: 'center' }))
    await snap('sample')
    assert.equal(await p.locator('.creditQuote').count(), 1)
    assert.doesNotMatch(await p.locator('.pairChoices').innerText(), /credit|lượt/i)
    await p.locator('.creditQuote summary').click()
    const starts = await p.locator('.creditQuote div span').allTextContents()
    assert.equal(starts.length, 3)
    if (available === 2) assert.ok(starts[0].includes('2'))
    if (available === 0) assert.ok(starts[0].includes('2'))
    if (available === 1) assert.ok(starts[0].includes('1'))
    if (available === 2) {
      await p.locator('nav [data-section=shop]').click()
      await p.locator('[data-sku=t5] .itemOpen').click()
      assert.ok(await p.locator('.sizeOptions button').first().isDisabled())
      await p.locator('.crumbs button').click()
      await p.locator('[data-sku=t1] .itemOpen').click()
      await p.locator('.sizeOptions button').first().click()
      await p.locator('.addLine').click()
      await d.locator('.bagRow a').waitFor()
      await close()
      await p.locator('.sizeTop button').click()
      for (const [i, value] of ['86', '68', '92'].entries())
        await d.locator('input[type=number]').nth(i).fill(value)
      await d.locator('form .primary').click()
      await p.locator('.siteHeader .tools .ico').nth(2).click()
      await d.locator('.bagCheck').waitFor()
      assert.equal(await d.locator('.bagRow a').count(), 0)
      await snap('stale')
      const audit = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
      assert.deepEqual(
        audit.violations.map((x) => [x.id, x.nodes[0].target]),
        [],
      )
      await d.locator('.bagCheck input').check()
      await d.locator('.bagRow a').waitFor()
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      lang,
      width,
      'quota',
      available,
      'one-tap sample verified, normal pairing after two scripted taps',
      ms,
      'ms, no API mutations',
      available === 2 ? 'and stale bag + stock checks' : '',
    )
  } finally {
    await ctx.close()
  }
}
async function slowMode(manual) {
  const ctx = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage(),
    errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  let resume
  const wait = new Promise((resolve) => {
    resume = resolve
  })
  await ctx.route('**/api/**', async (r) => {
    if (!r.request().url().endsWith('/api/mode')) errs.push('write')
    await wait
    await r.fulfill({ json: { live: true, available: 2, sessionRemaining: 6 } })
  })
  try {
    page.setDefaultTimeout(7700)
    const pendingMode = page.waitForRequest((r) => r.url().endsWith('/api/mode'), {
      timeout: 32000,
    })
    await page.goto(site, { waitUntil: 'domcontentloaded', timeout: 32000 })
    await pendingMode
    await page.locator('.sampleEntry').click()
    await page.locator('.dayColumns').waitFor()
    if (manual) await page.locator('.pairChoices button').nth(1).click()
    const ready = page.waitForResponse((r) => r.url().endsWith('/api/mode'))
    resume()
    await ready
    await page
      .locator('.outfitCheck > button.primary')
      .filter({ hasText: /2 credit/ })
      .waitFor()
    await page
      .locator('.pairChoices button[aria-pressed=true]')
      .filter({ hasText: manual ? /Cardigan/ : /Jeans/ })
      .waitFor()
    assert.equal(await page.locator('.flatCombo img').count(), 2)
    assert.deepEqual(errs, [])
    console.log(
      'PASS delayed mode resolves to two credits and ' +
        (manual ? 'preserves manual cardigan' : 'updates untouched sample to jeans'),
    )
  } finally {
    resume()
    await ctx.close()
  }
}
try {
  await Promise.all([slowMode(false), slowMode(true)])
  for (const n of [2, 1, 0]) await Promise.all([run(n, 'vi', 320), run(n, 'en', 390)])
} finally {
  await browser.close()
}
