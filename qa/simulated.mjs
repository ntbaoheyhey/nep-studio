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
  mode = 'mock'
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
      return r.fulfill({ json: { key: 'mock' + starts } })
    }
    if (api === 'poll') {
      polls++
      return r.fulfill({ body: trial, contentType: 'image/jpeg' })
    }
    if (api === 'brand') return r.continue()
    return r.fulfill({ json: { ok: true } })
  })
  await p.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle', timeout: 30000 })
  await tap('Try on me')
  const img = d.locator('input[type=file]')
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
  await tap(/Generate preview/, d)
  await d.getByText('Stop here').waitFor({ timeout: 12000 })
  await tap('Stop here', d)
  assert.equal(starts, 1)
  await tap('Try on me')
  await tap(/Continue/, d)
  await d.getByText('Compare looks', { exact: true }).waitFor({ timeout: 20000 })
  await tap('Compare with previous layer', d)
  assert.equal(await d.locator('img[alt="Previous AI preview"]').count(), 1)
  await tap('Compare with original', d)
  console.log('mock first', starts, polls)
  assert.equal(starts, 2)
  await tap('Close', d)
  await tap('Dinner')
  await tap('Try on me')
  await tap(/Continue/, d)
  await d.getByText('Compare looks', { exact: true }).waitFor({ timeout: 16000 })
  assert.equal(starts, 3)
  console.log('mock shared', starts, polls)
  await tap('Delete photo & results', d)
  assert.equal(await d.locator('img.portrait').count(), 0)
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
