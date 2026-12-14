// Test the two photo workflows at the shop boundary. No camera or paid requests.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = Boolean(process.env.WEBKIT)
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const out = 'work/mix-' + (wk ? 'webkit' : 'chrome')
mkdirSync(out, { recursive: true })

async function exercise(width, lang, sku) {
  const ctx = await browser.newContext({
    locale: 'en-US',
    viewport: { width, height: width === 320 ? 640 : 844 },
    reducedMotion: 'reduce',
    isMobile: width < 781,
    hasTouch: width < 781,
  })
  const p = await ctx.newPage()
  const issues = []
  const vi = lang === 'vi'
  p.setDefaultTimeout(8500)
  p.on('pageerror', (e) => issues.push(e.message))
  await ctx.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) {
      issues.push('Unexpected API action')
      return r.abort()
    }
    return r.fulfill({ json: { live: true, available: 2, sessionRemaining: 6 } })
  })
  await p.addInitScript(() => {
    window.cameraCalls = 0
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          window.cameraCalls++
          throw new Error('Camera blocked in test')
        },
      },
    })
  })
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: out + '/' + width + '-' + lang + '-' + name + '.png' })
    assert.ok(
      await p.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll('.capturePanel,.closet,.outfitCheck,.ownedCards,.quickPair'),
        ].every((x) => x.scrollWidth <= x.clientWidth + 1),
      ),
      name + ' overflow',
    )
  }
  try {
    await p.goto(base, { waitUntil: 'networkidle', timeout: 35000 })
    if (vi) await p.click('header .language')
    const card = p.locator('[data-sku="' + sku + '"]')
    const mix = card.getByRole('button', { name: vi ? /^Phối đồ sẵn có ·/ : /^Mix & match ·/ })
    const direct = card.getByRole('button', { name: vi ? /^Thử trên ảnh ·/ : /^Try on me ·/ })
    assert.equal(await mix.count(), 1)
    assert.equal(await direct.count(), 1)
    await shot('shop')
    // The metadata and product photo both open details, even with a two-line product name.
    const title = card.locator('.skuInfo strong')
    await title.scrollIntoViewIfNeeded()
    const bounds = await title.boundingBox()
    await p.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    await p.waitForSelector('.pdp')
    assert.match(await p.locator('.pairCTA').innerText(), vi ? /miễn phí/ : /free/)
    await p.click('.crumbs button')
    await mix.click()
    await p.waitForSelector('.mixEquation')
    await shot('intro')
    const expected = await p.locator('.selectedSample img').getAttribute('src')
    assert.equal(expected, '/img/' + sku + '.webp')
    assert.equal(await p.locator('.styledSample img').count(), 3)
    const groups = await p
      .locator('.styledSample img')
      .evaluateAll((nodes) => nodes.map((n) => n.className).sort())
    assert.deepEqual(groups, ['bottom', 'outer', 'top'])
    const hint = await p.locator('#garment-hint').innerText()
    assert.match(hint, vi ? /không chụp người/ : /no people/i)
    await p
      .getByRole('button', { name: vi ? 'Thử với đồ mẫu' : 'Try with sample clothes', exact: true })
      .click()
    const board = p.getByRole('region', { name: vi ? 'Bộ đồ của bạn' : 'Your outfit' })
    await board.waitFor()
    await p.waitForFunction(() => document.activeElement?.classList.contains('previewHolder'))
    const rail = await p.locator('.crumbs').boundingBox(),
      rect = await board.boundingBox()
    assert.ok(
      rect.y >= rail.y + rail.height - 2 && rect.y < p.viewportSize().height - 120,
      'board hidden',
    )
    assert.equal(await board.locator('.flatCombo img').count(), 2)
    await shot('sample')
    const choices = board.locator('.pairChoices button')
    assert.equal(await choices.count(), 3)
    assert.doesNotMatch((await choices.allTextContents()).join(' '), /credit|lượt/i)
    await choices.last().focus()
    await p.keyboard.press('Enter')
    await board.locator('.flatCombo.trio').waitFor()
    assert.ok(await choices.last().evaluate((node) => node === document.activeElement))
    assert.equal(await board.locator('.flatCombo img').count(), 3)
    await board.locator('.wardrobeOffer button').click()
    assert.equal(await board.locator('.flatCombo img').count(), 2)
    await board.locator('.editMix').click()
    await p.waitForSelector('.capturePanel')
    assert.equal(await p.locator('.ownedCards').count(), 0)
    assert.equal(await p.evaluate(() => window.cameraCalls), 0)
    const [picker] = await Promise.all([
      p.waitForEvent('filechooser'),
      p.getByRole('button', { name: vi ? 'Chọn ảnh' : 'Upload photos', exact: true }).click(),
    ])
    assert.ok(picker.isMultiple())
    const [photo, kind] = sku === 'b1' ? ['t3', 'tee'] : ['b3', 'jeans']
    await picker.setFiles('public/img/' + photo + '.jpg')
    await p.locator('.slotCopy select').selectOption(kind)
    await shot('garment')
    await p.getByRole('button', { name: vi ? 'Xem bộ đồ' : 'See outfit', exact: true }).click()
    await board.waitFor()
    await board.locator('.editMix').click()
    assert.equal(await p.locator('.slotCopy select').inputValue(), kind)
    await p.locator('.slotCopy button').click()
    const ai = board.getByRole('button', {
      name: vi ? /^Thử bộ này trên ảnh tôi/ : /^Try this outfit on me/,
    })
    assert.match(await ai.innerText(), vi ? /2 lượt/ : /2 credits/)
    await ai.click()
    const d = p.locator('dialog[open]')
    await d.locator('.guidance h3').waitFor()
    assert.match(
      await d.locator('.guidance h3').innerText(),
      vi ? /toàn thân/ : /full-body photo of you/,
    )
    assert.equal(await d.locator('.progress .flex').count(), 2)
    assert.equal(await d.locator('.consent input').isChecked(), false)
    await d.locator('.sheethead button').click()
    await p.click('nav [data-section=shop]')
    await direct.click()
    await d.locator('.guidance h3').waitFor()
    assert.equal(await d.locator('.progress .flex').count(), 1)
    assert.equal(await d.locator('.consent input').isChecked(), false)
    assert.equal(await p.evaluate(() => window.cameraCalls), 0)
    assert.deepEqual(issues, [])
    console.log(
      'PASS',
      width,
      lang,
      sku,
      'separate garment and portrait paths, free comparison, editable uploads, no writes',
    )
  } finally {
    await ctx.close()
  }
}
try {
  for (const cases of [
    [
      [390, 'en', 't1'],
      [320, 'vi', 'b1'],
    ],
    [
      [820, 'en', 'o1'],
      [1366, 'en', 't1'],
    ],
  ]) {
    await Promise.all(cases.map((args) => exercise(...args)))
  }
} finally {
  await browser.close()
}
