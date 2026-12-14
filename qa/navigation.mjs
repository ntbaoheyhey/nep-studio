// Exercise the real rendered controls. Block every generation and mutation request.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const base = process.argv[2] || 'http://127.0.0.1:4317/'
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const folder = 'work/navigation-' + (wk ? 'webkit' : 'chrome')
mkdirSync(folder, { recursive: true })
const sizes = [
  [390, 844],
  [568, 320],
  [1366, 768],
  [320, 568],
  [360, 740],
  [375, 667],
  [780, 1024],
  [781, 1024],
  [820, 1050],
  [844, 390],
  [1024, 768],
  [1440, 960],
]
const only = process.env.NAV_WIDTHS?.split(',').map(Number)
const failures = []
const closeEnough = (a, b, description) =>
  assert.ok(Math.abs(a - b) <= 1, description + ' ' + a + ' vs ' + b)
async function exercise(width, height, lang) {
  const name = width + 'x' + height + '-' + lang
  const context = await browser.newContext({
    viewport: { width, height },
    locale: lang === 'vi' ? 'vi-VN' : 'en-US',
    isMobile: width <= 780 || height < 500,
    hasTouch: width < 1024,
    reducedMotion: 'reduce',
  })
  const p = await context.newPage()
  const errors = []
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
  const shot = async (label) => {
    if ([320, 390, 568, 820, 1366].includes(width) || label === 'FAIL')
      await p.screenshot({ path: folder + '/' + name + '-' + label + '.jpg', quality: 90 })
  }
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 100)))
  p.setDefaultTimeout(4400)
  await context.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) errors.push('Unexpected API request')
    return r.fulfill({ json: { live: false, available: 0 } })
  })
  const buttons = 'header nav button'
  const nav = (key) => p.locator(buttons + '[data-section="' + key + '"]')
  const dialog = p.locator('dialog[open]')
  const content = dialog.locator('.content')
  const tool = (index) => p.locator('header .tools .ico').nth(index)
  const scroll = async (y = 1e5) => {
    await p.evaluate((y) => window.scrollTo(0, y), y)
    await frame()
  }
  const position = () => p.evaluate(() => window.scrollY)
  const close = async () => {
    await dialog.locator('.sheethead button').click()
    await dialog.waitFor({ state: 'detached' })
    await frame()
  }
  const geometry = async () =>
    p.evaluate(() => {
      const header = document.querySelector('header')
      const boxes = [...header.querySelectorAll('button')]
        .filter((x) => x.offsetWidth)
        .map((x) => {
          const b = x.getBoundingClientRect()
          return [
            b.x,
            b.y,
            b.width,
            b.height,
            x.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)),
          ]
        })
      return {
        y: header.getBoundingClientRect().top,
        boxes,
        overflow: Math.max(
          0,
          ...[
            document.documentElement,
            ...document.querySelectorAll('dialog .content,.bar,header nav'),
          ].map((x) => x.scrollWidth - x.clientWidth),
        ),
        active: header.querySelector('nav [aria-current]')?.dataset.section,
      }
    })
  let baseline,
    shift = 0,
    restoration = 0,
    stage = 'load'
  async function stable(current) {
    await frame()
    const g = await geometry()
    baseline ??= g
    assert.equal(g.active, current, 'active tab')
    assert.equal(g.overflow, 0, 'overflow')
    assert.equal(g.boxes.length, baseline.boxes.length)
    shift = Math.max(shift, Math.abs(g.y))
    for (const [i, box] of g.boxes.entries()) {
      assert.ok(
        box[4] && box[2] >= 43.9 && box[3] >= 43.9,
        'clipped or small control ' + i + ' ' + box,
      )
      for (let n = 0; n < 4; n++) shift = Math.max(shift, Math.abs(baseline.boxes[i][n] - box[n]))
    }
    assert.ok(shift <= 1, 'masthead moved ' + shift)
  }
  async function restored(saved) {
    await frame()
    restoration = Math.max(restoration, Math.abs((await position()) - saved))
    assert.ok(restoration <= 1, 'scroll restoration error ' + restoration)
    assert.ok(
      await p.evaluate(
        () => !document.querySelector('main').inert && document.body.style.overflow !== 'hidden',
      ),
    )
  }
  const pinned = async (selector) => {
    const r = await p.locator(selector).boundingBox(),
      mast = await p.locator('header').boundingBox()
    closeEnough(r.y, mast.y + mast.height, selector)
  }
  const visible = async (item) => {
    await frame()
    const hit = await item.evaluate((x) => {
      const b = x.getBoundingClientRect()
      return [
        b.x,
        b.y,
        b.width,
        b.height,
        x.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)),
      ]
    })
    assert.ok(hit[4], 'covered ' + item + ' ' + hit)
  }
  async function panel(key) {
    await nav(key).click()
    await p.locator('dialog[open][data-panel="' + key + '"]').waitFor()
    assert.equal(await dialog.count(), 1)
    await stable(key)
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector('main').inert &&
          document.querySelector('dialog').contains(document.activeElement),
      ),
    )
    await content.evaluate((x) => x.scrollTo(0, 1e5))
    await frame()
    const pin = await dialog.locator('.panelTools').boundingBox()
    const region = await content.boundingBox()
    assert.ok(
      pin.y >= region.y - 1 && pin.y + pin.height <= region.y + region.height + 1,
      'lost panel toolbar',
    )
    await visible(
      dialog.locator(key === 'chat' ? '.panelTools input' : '.segments button:first-child'),
    )
    await shot(key)
    if (width === 390) {
      const audit = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
      assert.deepEqual(
        audit.violations.map((x) => [x.id, x.nodes[0].target]),
        [],
      )
    }
  }
  try {
    await p.goto(base, { waitUntil: 'networkidle', timeout: 35000 })
    if (lang === 'vi') await p.locator('header .language').click()
    await p.locator('html[lang=' + lang + '] .itemGrid').waitFor()
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await p.locator(buttons + ':visible').count(), width <= 780 ? 4 : 5)
    await stable('shop')
    await shot('top')
    stage = 'end of shop'
    await scroll()
    await stable('shop')
    await pinned('.catalogueBar')
    await scroll(612)
    await stable('shop')
    await pinned('.catalogueBar')
    const start = await position()
    await shot('shop')
    stage = 'collection'
    await panel('catalog')
    await dialog.locator('.segments button').nth(1).click()
    await frame()
    const first = await dialog.locator('.products').boundingBox(),
      tabs = await dialog.locator('.panelTools').boundingBox()
    assert.ok(first.y >= tabs.y + tabs.height - 1, 'first item under tabs')
    await dialog.locator('.tile .own').last().focus()
    await visible(dialog.locator('.tile .own').last())
    await visible(dialog.locator('.segments button').first())
    stage = 'stylist'
    await panel('chat')
    const input = dialog.locator('form.panelTools input')
    await input.fill(lang === 'vi' ? 'Đi làm rồi ăn tối' : 'Office then dinner')
    await input.press('Enter')
    await dialog.locator('.bubble[role=status]').waitFor()
    if ([320, 390, 568].includes(width)) {
      for (const message of lang === 'vi'
        ? ['Không váy', 'Dưới 1,5 triệu']
        : ['No skirts', 'Under 1.5m']) {
        await input.fill(message)
        await input.press('Enter')
        await frame()
      }
      const replies = dialog.locator('.bubble[role=status]')
      assert.equal(await replies.count(), 3)
      await visible(replies.last())
    }
    await content.evaluate((x) => x.scrollTo(0, 1e5))
    await frame()
    await visible(input)
    await dialog.locator('input[type=number]').first().focus()
    await visible(dialog.locator('input[type=number]').first())
    await p.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    await restored(start)
    assert.ok(await nav('chat').evaluate((x) => document.activeElement === x), 'escape focus')
    stage = 'close and shade'
    await nav('chat').click()
    await nav('catalog').click()
    await stable('catalog')
    if (width > 780) {
      await p.mouse.click(5, Math.ceil((await p.locator('header').boundingBox()).height + 35))
      await dialog.waitFor({ state: 'detached' })
    } else await close()
    await restored(start)
    stage = 'filters'
    await p.locator('.catTabs button').nth(1).click()
    await frame()
    assert.equal(await p.locator('.shopItem').count(), 6)
    const rail = await p.locator('.catalogueBar').boundingBox()
    assert.ok((await p.locator('.itemGrid').boundingBox()).y >= rail.y + rail.height - 1)
    await p.locator('.filterNav').click()
    await dialog.locator('select').selectOption('low')
    await dialog.locator('button.primary').click()
    await dialog.waitFor({ state: 'detached' })
    stage = 'product and wardrobe'
    const card = p.locator('.itemOpen').nth(4)
    await card.evaluate((x) => x.scrollIntoView({ block: 'center' }))
    await frame()
    await card.evaluate((x) =>
      x.addEventListener('click', () => (window.gridY = scrollY), { once: true }),
    )
    await card.click()
    await p.locator('.pdp').waitFor()
    const gridY = await p.evaluate(() => window.gridY)
    await scroll()
    await stable('shop')
    await pinned('.crumbs')
    await p.locator('.pairCTA').click()
    await p.locator('.closet').waitFor()
    await scroll()
    await stable('shop')
    await pinned('.crumbs')
    await p.locator('.crumbs button').click()
    await p.locator('.pdp').waitFor()
    await p.locator('.crumbs button').click()
    await p.locator('.itemGrid').waitFor()
    await restored(gridY)
    assert.equal(await p.locator('.shopItem').count(), 6)
    stage = 'product panel to shop'
    await card.click()
    await p.locator('.pdp').waitFor()
    await nav('chat').click()
    await nav('shop').click()
    await p.locator('.itemGrid').waitFor()
    await nav('shop').click()
    await scroll()
    stage = 'search after deep scroll'
    await tool(0).click()
    const search = p.locator('.storeSearch input')
    await search.waitFor()
    await visible(search)
    assert.ok(await search.evaluate((x) => x === document.activeElement))
    await search.fill('Luma')
    assert.ok((await p.locator('.shopItem').count()) < 18)
    await tool(0).click()
    await p.locator('.storeSearch').waitFor({ state: 'detached' })
    await p.locator('.starItem').first().click()
    await tool(1).click()
    assert.equal(await p.locator('.shopItem').count(), 1)
    await tool(1).click()
    stage = 'bag and fit'
    await tool(2).click()
    assert.ok(await dialog.evaluate((d) => d.matches(':modal')))
    await close()
    if (width <= 780) {
      await tool(3).click()
      await dialog.locator('[data-section=fit]').click()
    } else await nav('fit').click()
    await dialog.locator('input[type=number]').first().waitFor()
    await close()
    stage = 'studio'
    await nav('catalog').click()
    await nav('studio').click()
    await p.locator('.studio').waitFor()
    await stable('studio')
    await scroll()
    await stable('studio')
    const studioY = await position()
    await shot('studio')
    if (width <= 780) await visible(p.locator('.call .primary'))
    await nav('chat').click()
    await stable('chat')
    await close()
    await restored(studioY)
    await tool(1).click()
    await close()
    await tool(2).click()
    await close()
    if (width <= 780) {
      await tool(3).click()
      await dialog.locator('[data-section=catalog]').click()
      await stable('catalog')
      await close()
    }
    await tool(0).click()
    await search.waitFor()
    await visible(search)
    await p.locator('.logo').click()
    await stable('shop')
    stage = 'language switch'
    await p.locator('.language').click()
    await p.locator('html[lang=' + (lang === 'vi' ? 'en' : 'vi') + ']').waitFor()
    await p.locator('.language').click()
    await stable('shop')
    if (width === 390) {
      stage = 'rotation'
      await nav('chat').click()
      for (const viewport of [
        { width: 844, height: 390 },
        { width: 390, height: 460 },
        { width, height },
      ]) {
        await p.setViewportSize(viewport)
        await frame()
        await content.evaluate((x) => x.scrollTo(0, 1e5))
        await visible(input)
        const g = await geometry()
        assert.equal(g.overflow, 0)
        closeEnough(g.y, 0, 'rotation')
      }
      await close()
      await stable('shop')
    }
    assert.deepEqual(errors, [])
    console.log('PASS', name, 'max shift', shift, 'max restore error', restoration)
  } catch (error) {
    failures.push(name + ' ' + stage)
    console.log('FAIL', name, stage, error.message.slice(0, 410), errors)
    await shot('FAIL').catch(() => {})
  } finally {
    await context.close()
  }
}
try {
  for (const [w, h] of sizes) {
    if (!only || only.includes(w)) await Promise.all(['en', 'vi'].map((lang) => exercise(w, h, lang)))
  }
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}
