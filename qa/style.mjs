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

async function checkStudio(p) {
  await p.click('header nav [data-section=fit]')
  await p.getByRole('button', { name: 'Rộng', exact: true }).click()
  await p.evaluate(() => document.fonts.ready)
  const centered = await p.locator('dialog .fitOptions .chip').evaluateAll((buttons) =>
    buttons.map((b) => {
      const range = document.createRange()
      range.selectNodeContents(b)
      const text = range.getBoundingClientRect()
      const box = b.getBoundingClientRect()
      return (
        Math.abs(text.left + text.width / 2 - box.left - box.width / 2) <= 1 &&
        Math.abs(text.top + text.height / 2 - box.top - box.height / 2) <= 3 &&
        box.height >= 44
      )
    }),
  )
  assert.deepEqual(centered, [true, true, true], 'Fit labels should be centered')
  await p.locator('dialog[open] .sheethead button').click()
  await p.click('header nav [data-section=studio]')
  const scene = p.locator('.visual .scene')
  for (const side of [0, 1]) {
    await p.locator('.visual .switch button').nth(side).click()
    await scene.evaluate((img) => img.decode())
    for (const [width, height] of [
      [844, 390],
      [1024, 600],
      [1280, 640],
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await p.setViewportSize({ width, height })
      const fits = await scene.evaluate((img) => {
        const photo = img.getBoundingClientRect()
        const header = document.querySelector('header').getBoundingClientRect()
        const controls = document.querySelector('.visual .switch').getBoundingClientRect()
        return (
          img.naturalHeight > 0 &&
          getComputedStyle(img).objectFit === 'contain' &&
          photo.top >= header.bottom &&
          photo.bottom <= controls.top &&
          controls.bottom <= innerHeight &&
          document.documentElement.scrollWidth <= innerWidth
        )
      })
      assert.ok(fits, 'Studio photo and controls must fit ' + width + 'x' + height)
    }
  }
  await p.setViewportSize({ width: 1366, height: 844 })
  console.log('PASS centered fit labels and 14 full Studio photo checks')
}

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
    assert.match(await p.locator('.sampleLabel').textContent(), /Mix & match demo/)
    await grid(18)
    await shot('english')
    await audit()
    const badCards = await cards.evaluateAll((items) =>
      items
        .filter((item) => {
          const [a, b] = [...item.querySelectorAll('.quickPair')].map((btn) =>
            btn.getBoundingClientRect(),
          )
          const frame = item.querySelector('.itemFrame')
          const image = frame.querySelector('img')
          const background = getComputedStyle(frame).backgroundColor
          return (
            a.right > b.left ||
            a.height < 44 ||
            b.height < 44 ||
            image.getBoundingClientRect().bottom > a.top + 1 ||
            background !== 'rgb(255, 255, 255)' ||
            getComputedStyle(image).filter !== 'none' ||
            background === getComputedStyle(item.closest('.store')).backgroundColor
          )
        })
        .map((el) => el.dataset.sku),
    )
    assert.deepEqual(badCards, [])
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
    assert.equal(await p.locator('.sampleLabel').textContent(), 'Phối đồ mẫu')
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
    if (width === 1366) await checkStudio(p)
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
