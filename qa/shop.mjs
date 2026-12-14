// Exercise every live catalogue entry and demo handoff using fresh browser storage.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { catalog } from '../lib/catalog.mjs'
import AxeBuilder from '@axe-core/playwright'
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome' })
const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const failures = []
async function shop(lang, width) {
  const ctx = await browser.newContext({
    viewport: { width, height: width < 600 ? 780 : 900 },
    isMobile: width < 600,
    hasTouch: width < 600,
    reducedMotion: 'reduce',
    locale: lang === 'vi' ? 'vi-VN' : 'en-US',
  })
  const p = await ctx.newPage()
  // An older tab may contain stale SKUs or partially migrated preferences.
  if (lang === 'vi')
    await p.addInitScript(() => {
      if (window.top !== window || location.pathname !== '/') return
      localStorage.setItem('nep:saved', JSON.stringify([{ first: 'work', a: ['missing'] }, null]))
      localStorage.setItem('nep:owned', '{}')
      localStorage.setItem('nep:selected', JSON.stringify({ t1: 'obsolete' }))
      localStorage.setItem(
        'nep:store:bag',
        JSON.stringify([null, { sku: 'missing', qty: 2, size: 'M' }]),
      )
    })
  p.setDefaultTimeout(5700)
  ctx.on('page', (page) => page.on('pageerror', (err) => failures.push(err.message)))
  p.on('pageerror', (err) => failures.push(err.message))
  await ctx.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) failures.push('Unexpected API request')
    return r.fulfill({ json: { live: false, available: 0 } })
  })
  const d = p.locator('dialog[open]')
  const close = () => d.locator('.sheethead button').click()
  const fit = async (page = p) => {
    const overflow = await page.evaluate(() =>
      Math.max(
        document.documentElement.scrollWidth - innerWidth,
        ...Array.from(
          document.querySelectorAll('dialog[open] .content'),
          (x) => x.scrollWidth - x.clientWidth,
        ),
      ),
    )
    assert.ok(overflow <= 1, 'overflow ' + overflow + ' at ' + page.url())
  }
  try {
    await p.goto(base, { waitUntil: 'networkidle', timeout: 35000 })
    if (lang === 'vi') await p.locator('header .language').click()
    await p.locator('html[lang=' + lang + '] .itemGrid').waitFor()
    let links = 0
    for (const item of catalog) {
      const id = item.id
      const card = p.locator('[data-sku="' + id + '"] .itemOpen')
      await card.click()
      const img = p.locator('.detailFrame img')
      await img.waitFor()
      await img.evaluate((x) => x.decode())
      assert.equal(await img.getAttribute('src'), item.image)
      assert.equal(await p.locator('#product-title').innerText(), item[lang])
      const sizes = p.locator('.sizeOptions button')
      assert.deepEqual(
        await sizes.allTextContents(),
        item.chart.map((x) => x.label),
      )
      await p.locator('.shopChart summary').click()
      assert.equal(await p.locator('.shopChart tbody tr').count(), item.chart.length)
      await fit()
      if (id === 't1') {
        await p.locator('.addLine').click()
        await p.getByRole('alert').waitFor()
        assert.equal(await d.count(), 0)
      }
      await sizes.nth(2).click()
      await p.locator('.addLine').click()
      const row = d.locator('.bagRow').filter({ hasText: item[lang] })
      await row.waitFor()
      await fit()
      const href = await row.locator('a').getAttribute('href')
      const dest = new URL(href, base)
      assert.equal(dest.pathname, '/shop/' + id)
      assert.equal(dest.searchParams.get('size'), item.chart[2].label)
      assert.equal(dest.searchParams.get('lang'), lang)
      const tab = await ctx.newPage()
      try {
        const page = await tab.goto(dest.href, { waitUntil: 'domcontentloaded', timeout: 20000 })
        assert.equal(page.status(), 200)
        await tab.locator('.paper img').evaluate((x) => x.decode())
        await fit(tab)
        assert.equal(await tab.locator('.paper h1').innerText(), item[lang])
        assert.match(await tab.locator('.paper').innerText(), /Fictional label|thương hiệu hư cấu/)
        if ((await tab.locator('.paper a.primary').getAttribute('href')) !== '/#product/' + id)
          failures.push('wrong shop return ' + lang + ' ' + id)
        if (id === 't1') {
          const report = await new AxeBuilder({ page: tab })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
            .analyze()
          failures.push(...report.violations.map((v) => v.id))
        }
        links++
      } finally {
        await tab.close()
      }
      await row.locator('.bagQty button').last().click()
      await close()
      await p.locator('.secondaryRow button').last().click()
      await p.locator('.studio').waitFor()
      assert.match(await p.locator('.pieces').innerText(), new RegExp(item[lang], 'i'))
      await fit()
      await p.locator('nav [data-section=shop]').click()
      await p.locator('.itemGrid').waitFor()
    }
    console.log(
      'CHECKED',
      lang,
      width,
      links,
      'products, size charts, bags, label handoffs, pinned looks',
    )
  } finally {
    await ctx.close()
  }
}
try {
  await Promise.all([shop('vi', 320), shop('en', 1280)])
  assert.deepEqual(failures, [])
  console.log('PASS complete shop')
} finally {
  await browser.close()
}
