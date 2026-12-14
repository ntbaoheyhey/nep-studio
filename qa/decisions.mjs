// Public-page behavior with an isolated, deterministic quota and no provider requests.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const url = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
async function journey(lang, width) {
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    locale: lang === 'vi' ? 'vi-VN' : 'en-US',
  })
  const vi = lang === 'vi'
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  p.setDefaultTimeout(5500)
  let erases = 0
  await p.route('**/api/**', (r) => {
    const path = new URL(r.request().url()).pathname
    if (path === '/api/mode')
      return r.fulfill({ json: { live: true, available: 2, sessionRemaining: 6 } })
    if (path === '/api/erase')
      return ++erases === 1 ? r.abort() : r.fulfill({ json: { erased: true } })
    errs.push(path)
    return r.abort()
  })
  const nav = (k) => p.locator('nav [data-section="' + k + '"]').click()
  const d = p.locator('dialog[open]')
  const close = () => d.locator('.sheethead button').click()
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    const max = await p.evaluate(() =>
      Math.max(
        document.documentElement.scrollWidth - innerWidth,
        ...[...document.querySelectorAll('dialog .content')].map(
          (x) => x.scrollWidth - x.clientWidth,
        ),
      ),
    )
    assert.ok(max <= 1, 'overflow ' + name + ' ' + max)
    await p.screenshot({
      path: 'work/decisions/' + (wk ? 'wk-' : 'ch-') + lang + '-' + name + '.jpg',
      quality: 93,
    })
  }
  try {
    await p.goto(url, { waitUntil: 'networkidle', timeout: 38000 })
    if (lang === 'vi') await p.locator('header .language').click()
    await p.locator('html[lang=' + lang + '] .itemGrid').waitFor()
    await shot('shop')
    const boxes = await p
      .locator('.shopItem')
      .first()
      .locator('.quickPair')
      .evaluateAll((xs) => xs.map((x) => x.getBoundingClientRect().toJSON()))
    assert.equal(boxes.length, 2)
    assert.ok(boxes[0].right <= boxes[1].left && boxes.every((b) => b.height >= 44))
    await p.locator('.quickTry').first().click()
    await d.locator('.previewDisclosure').waitFor()
    assert.equal(await d.locator('.progress .flex').count(), 1)
    await shot('single')
    await d.locator('input[type=file]').first().setInputFiles('public/img/b1.jpg')
    await d.locator('.guidance img').waitFor()
    await d.locator('.danger').click()
    await d.locator('.eraseNotice[role=alert]').waitFor()
    assert.equal(await d.locator('.guidance img').count(), 0)
    await shot('unlink')
    await d.locator('.eraseNotice button').click()
    await d
      .locator('.eraseNotice[role=status]')
      .getByText(/unlinked|đã gỡ|và gỡ/i)
      .waitFor()
    assert.equal(erases, 2)
    await close()
    await p.locator('.sizeOptions button').nth(2).click()
    await p.locator('.addLine').click()
    await d.locator('.bagRow').waitFor()
    await close()
    await nav('studio')
    await p.locator('.studio').waitFor()
    await p.locator('.siteHeader .tools .ico').nth(2).click()
    assert.equal(await d.locator('.bagRow').count(), 1)
    assert.match(await d.innerText(), /390.000/)
    await close()
    await p.locator('.switch button').nth(1).click()
    await p.locator('.studioQuick').click()
    await d.locator('.previewChoice').waitFor()
    assert.equal(await d.locator('.progress .flex').count(), 2)
    assert.ok(!(await d.locator('.consent input').isChecked()))
    await close()
    await p.locator('.call button.primary').click()
    const fallback = d.locator('.previewChoice button')
    await fallback.waitFor()
    await shot('limit')
    await fallback.click()
    assert.equal(await d.locator('.progress .flex').count(), 2)
    assert.equal(await d.locator('input[type=checkbox]').isChecked(), false)
    await close()
    await p.locator('.rowhead .link').first().click()
    for (const [i, n] of ['86', '68', '92'].entries())
      await d.locator('input[type=number]').nth(i).fill(n)
    await d.locator('form button.primary').click()
    await close()
    await p.locator('.planTools button').first().click()
    await d.locator('.fit button.chip').first().click()
    await shot('list')
    await d.locator('.transferBag').click()
    await d.locator('.bagRow').first().waitFor()
    const lines = await d.locator('.bagRow b').allTextContents()
    assert.ok(lines.length >= 2 && new Set(lines).size === lines.length)
    assert.ok(!lines.some((x) => /Pleated wide-leg|Quần ly ống rộng/.test(x)))
    await shot('bag')
    await close()
    await nav('chat')
    const input = d.locator('.panelTools input')
    await input.fill(vi ? 'Đi làm rồi ăn tối, không mặc blazer' : 'Office then dinner, no blazer')
    await input.press('Enter')
    await d.locator('.bubble[role=status]').waitFor()
    assert.equal(
      await d
        .getByRole('button', { name: vi ? 'Không áo khoác' : 'No jacket', exact: true })
        .getAttribute('aria-pressed'),
      'true',
    )
    assert.deepEqual(errs, [])
    console.log(
      'PASS',
      lang,
      width,
      'direct try-on, failed erase, retry, capped subset, owned item, bag continuity, stylist negation',
    )
  } finally {
    await p.close()
  }
}
try {
  await Promise.all([journey('en', 390), journey('vi', 320)])
} finally {
  await browser.close()
}
