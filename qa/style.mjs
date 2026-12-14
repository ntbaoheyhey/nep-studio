// Exercise the public UI without spending credits, taking photos or posting data.
import { chromium, webkit } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const url = process.argv[2] || 'http://127.0.0.1:4317/'
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const dir = 'work/style-' + (wk ? 'wk' : 'ch')
mkdirSync(dir, { recursive: true })
async function verify(width) {
  const ctx = await browser.newContext({
    viewport: { width, height: width === 320 ? 568 : 844 },
    isMobile: width < 780,
    hasTouch: width < 780,
    locale: 'vi-VN',
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  const issues = []
  p.setDefaultTimeout(9500)
  p.on('pageerror', (e) => issues.push(e.message))
  await ctx.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) issues.push('Unexpected write')
    return r.fulfill({ json: { live: true, available: 2, sessionRemaining: 6 } })
  })
  const shot = async (title) => {
    await p.evaluate(() => document.fonts.ready)
    const clipped = await p.evaluate(() => {
      const selectors = [
        'html',
        'header .bar',
        'header nav',
        '.catalogueBar',
        'dialog .content',
        '.campaignAction',
        '.sampleActions',
        '.filterActions',
      ]
      return [...document.querySelectorAll(selectors.join(','))]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.className, el.scrollWidth - el.clientWidth])
    })
    assert.deepEqual(clipped, [], title + ' horizontal overflow ' + JSON.stringify(clipped))
    await p.screenshot({ path: dir + '/' + width + '-' + title + '.png' })
  }
  const audit = async () => {
    if (width !== 390) return
    const result = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    const flags = result.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])
    if (flags.length) issues.push(flags)
  }
  const cards = p.locator('.shopItem')
  const grid = async (n) => {
    await p.waitForFunction((count) => document.querySelectorAll('.shopItem').length === count, n)
    return cards.evaluateAll((items) => items.map((node) => node.dataset.sku))
  }
  const d = p.locator('dialog[open]')
  try {
    await p.goto(url, { waitUntil: 'networkidle', timeout: 35000 })
    await p.waitForSelector('html[lang=en] .itemGrid')
    assert.equal(await p.locator('.language').innerText(), 'VI')
    assert.equal(await p.locator('.sampleEntry').innerText(), 'Try sample looks')
    await grid(18)
    await shot('english')
    await audit()
    const badButtons = await cards.evaluateAll((items) =>
      items
        .filter((item) => {
          const [a, b] = [...item.querySelectorAll('.quickPair')].map((btn) =>
            btn.getBoundingClientRect(),
          )
          const img = item.querySelector('.itemFrame img').getBoundingClientRect()
          return a.right > b.left || a.height < 44 || b.height < 44 || img.bottom > a.top + 1
        })
        .map((el) => el.dataset.sku),
    )
    assert.deepEqual(badButtons, [])
    await p.click('.filterNav')
    await d.locator('[data-color=green]').click()
    await d.locator('[data-color=red]').click()
    await grid(4)
    await d.locator('.stockFilters button').getByText('XS', { exact: true }).click()
    assert.deepEqual((await grid(3)).sort(), ['b6', 't1', 't6'])
    await shot('filters')
    await audit()
    await d.locator('.filterActions .primary').click()
    await p.click('[data-sku=t1] .itemOpen')
    await p.waitForSelector('.pdp')
    await p.click('.crumbs button')
    assert.deepEqual((await grid(3)).sort(), ['b6', 't1', 't6'])
    await p.locator('.appliedFilters button').filter({ hasText: 'Red' }).click()
    assert.deepEqual(await grid(1), ['b6'])
    await p.locator('.catTabs button').nth(1).click()
    await p.waitForSelector('.empty')
    await p.click('.empty button')
    await grid(18)
    await p.click('.language')
    await p.waitForSelector('html[lang=vi]')
    await p.reload({ waitUntil: 'networkidle', timeout: 35000 })
    await p.waitForSelector('html[lang=vi] .itemGrid')
    await shot('vietnamese')
    if (!wk && width === 1366) {
      const client = await ctx.newCDPSession(p)
      await client.send('DOM.enable')
      await client.send('CSS.enable')
      const { root } = await client.send('DOM.getDocument')
      const selectors = [
        '[data-section=shop]',
        '[data-section=studio]',
        '[data-section=catalog]',
        '.navFull',
        '[data-section=fit]',
        '.shopTitle h1',
        '.campaign p',
        '.skuInfo strong',
        '.sampleEntry',
      ]
      for (const selector of selectors) {
        const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector })
        const { fonts } = await client.send('CSS.getPlatformFontsForNode', { nodeId })
        console.log(selector, fonts.map((f) => f.familyName + ' (' + f.glyphCount + ')').join(', '))
        assert.ok(
          fonts.length &&
            fonts.every(
              (f) =>
                f.isCustomFont &&
                f.familyName.includes(
                  selector === '.shopTitle h1' ? 'Nunito' : 'Plus Jakarta Sans',
                ),
            ),
          selector,
        )
      }
    }
    await p.click('.language')
    await p.waitForSelector('html[lang=en]')
    await p.reload({ waitUntil: 'networkidle', timeout: 35000 })
    assert.equal(await p.locator('html').getAttribute('lang'), 'en')
    assert.deepEqual(issues, [])
    console.log(
      'PASS',
      width,
      'English first, language persistence, colors, stock, clear, return, card bounds',
    )
  } finally {
    await ctx.close()
  }
}
try {
  for (const w of [390, 320, 820, 1366]) await verify(w)
} finally {
  await browser.close()
}
