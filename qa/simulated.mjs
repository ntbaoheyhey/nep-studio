import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const p = await browser.newPage({
  viewport: { width: 360, height: 800 },
  isMobile: true,
  hasTouch: true,
})
p.setDefaultTimeout(7000)
let starts = 0,
  polls = 0,
  order = []
const trial = readFileSync('public/img/b1.jpg')
const d = p.locator('dialog[open]'),
  tap = (name, root = p) =>
    root
      .getByRole('button', { name, exact: typeof name === 'string' })
      .first()
      .click()
try {
  await p.route('**/api/*', async (r) => {
    let api = r.request().url().split('/').at(-1)
    if (api === 'mode') {
      const res = await r.fetch()
      return r.fulfill({ response: res, json: { available: 5, live: true } })
    }
    if (api === 'start') {
      starts++
      order.push(r.request().headers()['x-item'])
      return r.fulfill({ json: { key: 'mock' + starts } })
    }
    if (api === 'poll') {
      polls++
      return r.fulfill({ body: trial, contentType: 'image/jpeg' })
    }
    if (api === 'brand') return r.continue()
    return r.fulfill({ json: { ok: true } })
  })
  await p.goto('http://127.0.0.1:4317/#studio', { waitUntil: 'networkidle', timeout: 30000 })
  await tap('Try on me')
  const img = d.locator('input[aria-label="Choose photo"]')
  await img.setInputFiles({
    name: 'wrong.jpeg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('invalid'),
  })
  await d.getByText(/Use a clear portrait/).waitFor()
  await img.setInputFiles({ name: 'fixture.jpg', mimeType: 'image/jpeg', buffer: trial })
  await d.getByText('Change photo', { exact: false }).first().waitFor()
  assert.equal(starts, 0)
  await d.locator('input[type=checkbox]').check()
  await tap(/Try full outfit/, d)
  await d.getByText('Compare looks', { exact: true }).waitFor({ timeout: 21000 })
  assert.ok(await d.getByText('Download outfit', { exact: true }).isVisible())
  await tap('Compare with previous layer', d)
  assert.equal(await d.locator('img[alt="Previous AI preview"]').count(), 1)
  await tap('Compare with original', d)
  console.log('mock first', starts, polls)
  assert.equal(starts, 2)
  await tap('Close', d)
  await tap('Dinner')
  await tap('Try on me')
  assert.equal(await d.locator('input[type=checkbox]').isChecked(), false)
  await d.locator('input[type=checkbox]').check()
  await tap(/Continue/, d)
  await d.getByText('Compare looks', { exact: true }).waitFor({ timeout: 16000 })
  assert.equal(starts, 3)
  console.log('mock shared', starts, polls)
  await d.locator('.accessories summary').click()
  await d.locator('input[aria-label="Accessory photo"]').setInputFiles('public/img/t1.jpg')
  await d.getByRole('button', { name: 'Remove Scarf' }).waitFor()
  await d.locator('input[type=checkbox]').check()
  await tap(/Continue outfit/, d)
  await d.getByText('Compare looks', { exact: true }).waitFor({ timeout: 18000 })
  assert.equal(starts, 4)
  console.log('mock accessory', starts, polls)
  await tap('Delete photo & results', d)
  assert.equal(await d.locator('img.portrait').count(), 0)
  await tap('Close', d)
  // Cold five-item outfit. One start gesture. No real network hits for generation.
  await tap('Try on me')
  await d
    .locator('input[aria-label="Choose photo"]')
    .setInputFiles({ name: 'fixture.jpg', mimeType: 'image/jpeg', buffer: trial })
  await d
    .getByText(/Change photo/)
    .first()
    .waitFor()
  await d.locator('.accessories summary').click()
  for (const [kind, fixture] of [
    ['scarf', 't1'],
    ['bag', 'b2'],
  ]) {
    await d.locator('.accessories select').selectOption(kind)
    await d
      .locator('input[aria-label="Accessory photo"]')
      .setInputFiles('public/img/' + fixture + '.jpg')
    await d.getByRole('button', { name: 'Remove ' + (kind === 'bag' ? 'Bag' : 'Scarf') }).waitFor()
  }
  await d.locator('input[type=checkbox]').check()
  await tap(/Try full outfit/, d)
  await d.getByText('Compare looks', { exact: true }).waitFor({ timeout: 30000 })
  assert.equal(starts, 9)
  assert.deepEqual(order.slice(-5), ['b1', 't1', 'o1', 'accessory', 'accessory'])
  assert.equal(await d.locator('a[download^="nep-clothsy-5"]').count(), 1)
  console.log('Cold 5-step run, one confirmation, full download', order.slice(-5))
  await tap('Delete photo & results', d)
  await tap('Close', d)
  await tap('For labels')
  for (let [k, v] of Object.entries({
    id: 'qa-01',
    brand: 'Local inventory test',
    en: 'Soft knit',
    vi: 'Áo len',
    material: 'silk',
    color: 'red',
    price: '720000',
    tags: 'casual',
    url: 'https://example.org/item',
    title: 'Merlot sleeveless high neck knit pullover',
    chart: 'S 78-85 70 54',
  }))
    await d.locator('[name=' + k + ']').fill(v)
  await d.locator('[name=occasions]').first().check()
  await d.locator('[name=seasons]').first().check()
  await d.locator('input[type=file]').setInputFiles('public/img/t1.jpg')
  await d.locator('input[type=checkbox]').last().check()
  await tap('Submit for review', d)
  await d.getByText(/Each row needs/).waitFor()
  await d.locator('textarea').fill('S 78-85 62-69 54')
  p.on('response', (r) => {
    if (r.url().endsWith('/api/brand')) console.log('local intake HTTP', r.status())
  })
  await tap('Submit for review', d)
  await d.getByText(/Received for manual/).waitFor()
  console.log('validated intake, deletion and local mock OK')
} catch (e) {
  console.log(e.message.slice(0, 480), (await d.innerText().catch(() => '')).slice(-370))
  process.exitCode = 1
} finally {
  await browser.close()
}
