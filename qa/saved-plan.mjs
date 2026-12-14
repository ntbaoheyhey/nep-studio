import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  locale: 'en-US',
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce',
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(6000)
await p.route('**/api/**', (r) => {
  if (!r.request().url().endsWith('mode')) errors.push('unexpected API')
  return r.fulfill({ json: { live: true, available: 1, sessionRemaining: 6 } })
})
const d = p.locator('dialog[open]')
const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
try {
  await p.goto(base + '#studio', { waitUntil: 'networkidle', timeout: 30000 })
  await click('Shopping list')
  assert.equal(await d.locator('a[href^="/shop/"]').count(), 0)
  await click('Close', d)
  await p.locator('nav [data-section=chat]').click()
  const input = d.locator('form.panelTools input')
  await input.fill('Office then dinner under 1.5m, do not include the poplin shirt')
  await input.press('Enter')
  await d.locator('.heard').waitFor()
  assert.match(await d.locator('.heard').innerText(), /Skip Poplin shirt/i)
  await click('Use this plan', d)
  await click('Dinner')
  const original = await p.locator('.pieces').innerText()
  await click('Saved looks')
  await click('Save both occasions', d)
  await d.locator('.savedPlan').waitFor()
  await p.screenshot({ path: 'work/decisions/' + (wk ? 'wk' : 'ch') + '-saved-pair.jpg' })
  const data = await p.evaluate(() => localStorage.getItem('nep:plans'))
  assert.doesNotMatch(data, /blob:|photo|body|messages|judge|fingerprint/i)
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await click('Saved looks')
  await click('Restore plan', d)
  await d.waitFor({ state: 'detached' })
  assert.equal(await p.locator('.pieces').innerText(), original)
  assert.equal(await p.locator('.switch button[aria-pressed=true]').innerText(), 'Dinner')
  await click('Edit plan')
  assert.equal(await d.locator('input[type=number]').first().inputValue(), '1500000')
  assert.match(await d.innerText(), /Poplin shirt/)
  await click('Clear filters & pins', d)
  await click('Pick a piece', d)
  await click('Edit plan', d)
  assert.equal(await d.locator('input[type=number]').first().inputValue(), '')
  assert.doesNotMatch(await d.innerText(), /Excluded · Poplin shirt|1.500.000/)
  await click('Use this plan', d)
  await click('Edit plan')
  assert.equal(await d.locator('input[type=number]').first().inputValue(), '')
  await click('Close', d)
  await click('Saved looks')
  await click('Remove saved plan', d)
  assert.equal(await d.locator('.savedPlan').count(), 0)
  await click('Close', d)
  await p.evaluate(() => localStorage.setItem('nep:owned', JSON.stringify(['o2'])))
  await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
  await click('Edit plan')
  await click('No jacket', d)
  await click('Just one occasion', d)
  await d.getByRole('button', { name: 'Dinner', exact: true }).last().click()
  assert.equal(
    await d.getByRole('button', { name: 'No jacket', exact: true }).getAttribute('aria-pressed'),
    'true',
  )
  await d.locator('input[type=number]').first().fill('900000')
  assert.equal(await d.getByRole('button', { name: 'Use this plan', exact: true }).count(), 0)
  await click('No jacket', d)
  assert.ok(await d.getByRole('button', { name: 'Use this plan', exact: true }).isEnabled())
  console.log(
    'PASS no-jacket survives removing and re-adding Dinner with owned cardigan at 900000 cap',
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS saved day, both outfits, dinner selection, budget and exclusions after reload; missing sizes cannot be purchased',
  )
} finally {
  await browser.close()
}
