// Black-box checks for focus visibility and history restoration, independent of layout classes.
import assert from 'node:assert/strict'
import { webkit, chromium } from 'playwright'
const address = process.argv[2] || 'http://127.0.0.1:4317/'
const kind = process.env.WEBKIT ? webkit : chromium
const browser = await kind.launch(kind === chromium ? { channel: 'chrome' } : {})
const check = async (width, height) => {
  const p = await browser.newPage({
    viewport: { width, height },
    locale: 'vi-VN',
    reducedMotion: 'reduce',
    isMobile: width < 800,
    hasTouch: width < 800,
  })
  p.setDefaultTimeout(4000)
  const frame = () =>
    p.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )
  try {
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/api/**', (r) => {
      if (!r.request().url().endsWith('/api/mode')) errors.push('Unexpected API request')
      return r.fulfill({ json: { live: false, available: 0 } })
    })
    await p.goto(address, { waitUntil: 'networkidle', timeout: 30000 })
    await p.locator('header .language').click()
    await p.evaluate(() => document.fonts.ready)
    const nav = p.getByRole('navigation')
    const tab = (name) => nav.getByRole('button', { name }).click()
    let blocked = [],
      tested = 0
    const audit = async (tag) => {
      const scope = p.getByRole('dialog')
      const isPanel = !!(await scope.count())
      const root = isPanel ? scope : p.getByRole('main')
      const buttons = await root
        .locator(
          'button:visible:enabled,input:visible:enabled,a:visible,summary:visible,select:visible',
        )
        .all()
      assert.ok(buttons.length > 0, tag)
      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i]
        if (tag === 'shop' && i >= 19 && i < buttons.length - 3) continue
        await btn.focus()
        await frame()
        const info = await btn.evaluate((x) => {
          let r = x.getBoundingClientRect()
          const label = (x.innerText || x.getAttribute('aria-label') || x.tagName)
            .slice(0, 17)
            .replaceAll('\n', ' ')
          const hit = (f) => x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + f))
          let visible = hit(r.height / 2),
            fit = hit(3) && hit(r.height - 3)
          return { visible, fit, y: Math.round(r.y), h: Math.round(r.height), label }
        })
        if (!info.visible || (!info.fit && info.h <= 100)) blocked.push([tag, info])
        tested++
      }
    }
    await p.keyboard.press('Tab')
    await audit('shop')
    const shop = p.getByRole('main')
    await shop.getByRole('button', { name: 'Áo', exact: true }).click()
    const open = shop.locator('article').nth(4).getByRole('button').first()
    await open.evaluate((x) => x.scrollIntoView({ block: 'center' }))
    await frame()
    await open.evaluate((x) =>
      x.addEventListener('click', () => (window.beforeY = scrollY), { once: true }),
    )
    await open.click()
    await p.getByRole('heading', { level: 1 }).first().waitFor()
    await p.waitForURL(/#product/)
    await p.waitForTimeout(170)
    await p.goBack()
    await p.getByRole('main').locator('article').first().waitFor()
    await p.waitForTimeout(190)
    const restore = await p.evaluate(() => [window.beforeY, scrollY])
    await tab('Bộ sưu tập')
    await audit('catalog')
    await tab(/Tư vấn|Hỏi phối đồ/)
    const input = p.getByRole('textbox', { name: 'Tin nhắn' })
    await input.fill('Đi làm rồi ăn tối')
    await input.press('Enter')
    await p.getByRole('status').first().waitFor()
    await audit('stylist')
    await tab(/^Phối đồ$/)
    await p.waitForURL(/#studio/)
    await p.waitForTimeout(200)
    await audit('studio')
    assert.deepEqual(errors, [])
    assert.ok(restore[0] > 0 && Math.abs(restore[0] - restore[1]) <= 1, 'browser back ' + restore)
    assert.deepEqual(blocked, [])
    console.log('PASS', width, 'focus checks', tested, 'browser back', restore)
  } finally {
    await p.close()
  }
}
try {
  for (const sizes of [
    [
      [320, 568],
      [568, 320],
      [390, 844],
    ],
    [
      [820, 1050],
      [1366, 768],
      [844, 390],
    ],
  ])
    await Promise.all(sizes.map((x) => check(...x)))
} finally {
  await browser.close()
}
