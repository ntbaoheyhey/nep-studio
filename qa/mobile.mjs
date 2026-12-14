import { chromium, webkit } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const url = process.argv[2] || 'http://127.0.0.1:4317/'
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', headless: true })
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
const p = await ctx.newPage(),
  errs = []
p.setDefaultTimeout(5500)
p.on('pageerror', (e) => errs.push(e.message.slice(0, 125)))
await ctx.route('**/api/start', (r) => {
  errs.push('unexpected credit')
  return r.abort()
})
const button = (name, root = p) =>
  root.getByRole('button', { name, exact: typeof name === 'string' }).first()
const hit = (name, root = p) => button(name, root).click()
const d = p.locator('dialog[open]'),
  shut = async () => hit('Close', d)
const shots = 'work/capture/'
fs.mkdirSync(shots, { recursive: true })
let current = '',
  violations = 0
async function shot(name) {
  current = name
  await p.waitForTimeout(230)
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: shots + name + '.png' })
  const wide = await p.evaluate(() => [
    document.documentElement.scrollWidth,
    document.querySelector('dialog .content')?.scrollWidth || 0,
  ])
  console.log(name, ...wide)
  assert.ok(wide[0] <= 390 && wide[1] <= 390)
}
async function audit() {
  let x = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  violations += x.violations.length
  console.log(
    'axe',
    x.violations
      .map((v) => [v.id, v.nodes.length, v.nodes[0].target])
      .flat(2)
      .join(' '),
  )
}
try {
  await p.goto(url.split('#')[0] + '#studio', { waitUntil: 'networkidle', timeout: 30000 })
  console.log(
    'page',
    await p.title(),
    await p.evaluate(() =>
      performance.getEntriesByType('resource').reduce((n, e) => n + e.transferSize, 0),
    ),
  )
  await shot('home')
  await audit()
  await hit('Dinner')
  await shot('night')
  await hit('Compare')
  await shot('compare')
  await audit()
  await shut()
  await hit('Office')
  await hit('Studio menu')
  await hit('Collection', d)
  await hit('Bottom', d)
  await d.locator('.tile').first().getByRole('button').first().click()
  await d.locator('.own').first().click()
  await shot('owned')
  await hit(/Complete look/, d)
  await shot('pinned')
  await p.locator('.swap').first().click()
  await shot('swap')
  await d.locator('.tile').nth(1).getByRole('button').first().click()
  await hit('Use change', d)
  await shot('changed')
  await hit('Find my size')
  let nums = d.locator('input[type=number]')
  for (let i = 0; i < 3; i++) await nums.nth(i).fill(['86', '68', '92'][i])
  await hit('Relaxed', d)
  await hit('Save my fit', d)
  await d.locator('details').first().locator('summary').click()
  await shot('fit')
  await audit()
  await shut()
  await hit('Shopping list')
  await shot('bag')
  const [newTab] = await Promise.all([
    ctx.waitForEvent('page'),
    d.locator('a[href^="/shop/"]').first().click(),
  ])
  await newTab.waitForLoadState('networkidle')
  console.log('shop', newTab.url(), (await newTab.locator('body').innerText()).slice(0, 170))
  assert.match(await newTab.locator('body').innerText(), /Fictional label/)
  await newTab.close()
  await shut()
  await hit('Try on me')
  await shot('preflight')
  await audit()
  if (await d.locator('.upload input[aria-label="Choose photo"]').count()) {
    assert.ok(await d.locator('button.primary').first().isDisabled())
  } else {
    assert.equal(await d.locator('.consent input').count(), 0)
    assert.ok(await d.getByRole('button', { name: 'Compare for free' }).isEnabled())
    assert.equal(await d.getByRole('button', { name: /Try full outfit/ }).count(), 0)
  }
  await shut()
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await hit('Studio menu')
  await hit('Ask stylist', d)
  const talk = async (s) => {
    await d.locator('input[aria-label="Message"]').fill(s)
    await hit('Send', d)
  }
  await talk('Hot, no skirts')
  await shot('followup')
  await talk('Office then dinner under 1.5m')
  await shot('chat')
  await d.locator('input[type=number]').fill('10')
  await shot('gap')
  await d.locator('input[type=number]').fill('1500000')
  await hit('Use this plan', d)
  await shot('planned')
  await hit('VI')
  await shot('vi')
  await hit('EN')
  await hit('Save look')
  await hit('Saved looks')
  await shot('saved')
  await shut()
  await hit('For labels')
  await shot('brand')
  await audit()
  console.log('done', errs)
  assert.equal(errs.length, 0)
  assert.equal(violations, 0)
} catch (e) {
  console.log('failed after', current, e.message.slice(0, 780), errs)
  console.log((await p.locator('body').innerText()).slice(-610))
  await p.screenshot({ path: shots + 'fail.png' })
  process.exitCode = 1
} finally {
  await browser.close()
}
