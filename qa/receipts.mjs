// Simulate the last public slot. Every write is intercepted. Only clothing fixtures are used.
import { strict as assert } from 'node:assert'
import { chromium, webkit } from 'playwright'
import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const base = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
async function check(vi, retry) {
  const w = vi ? 320 : 390
  const ctx = await browser.newContext({
    locale: vi ? 'vi-VN' : 'en-US',
    viewport: { width: w, height: 812 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const p = await ctx.newPage()
  const d = p.locator('dialog[open]')
  const errors = [],
    starts = [],
    polls = []
  let available = 1
  const mock = 'b'.repeat(64)
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7800)
  await p.route('**/api/**', (r) => {
    const req = r.request(),
      headers = req.headers(),
      path = new URL(req.url()).pathname
    if (path === '/api/mode')
      return r.fulfill({ json: { live: true, available, sessionRemaining: available } })
    if (path === '/api/release' || path === '/api/erase')
      return r.fulfill({ json: { released: true, erased: true } })
    if (path === '/api/start') {
      if (headers['x-consent'] !== 'adult-rights-review90') errors.push('missing consent')
      starts.push(JSON.parse(headers['x-chain']))
      if (starts.length === 1 && retry)
        return r.fulfill({ status: 422, json: { code: 'REJECTED', refundKey: mock } })
      if (retry && headers['x-retry-refunded'] !== mock) errors.push('invalid refund authorization')
      available = 0
      return r.fulfill({ json: { key: 'opaque-provider-job' } })
    }
    if (path === '/api/poll') {
      if (req.postData() || headers['x-judge']) errors.push('unexpected upload or code')
      polls.push(headers['x-chain'] ? JSON.parse(headers['x-chain']) : headers['x-job'])
      if (!retry && polls.length === 1) return r.fulfill({ status: 409, json: { code: 'NO_RESULT' } })
      return r.fulfill({ contentType: 'image/jpeg', body: readFileSync('public/img/b1.jpg') })
    }
    errors.push(path)
    return r.abort()
  })
  const receipt = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('nep:receipt-v1')))
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    assert.ok(await d.locator('.content').evaluate((x) => x.clientWidth + 1 >= x.scrollWidth))
    await p.screenshot({
      path: 'work/decisions/' + (wk ? 'wk-' : 'ch-') + (vi ? 'vi-' : 'en-') + name + '.jpg',
      quality: 93,
    })
  }
  try {
    await p.goto(base, { waitUntil: 'networkidle', timeout: 34000 })
    if (vi) await p.locator('header .language').click()
    await p.locator('.quickTry').first().click()
    await d.locator('.upload input[type=file]').first().setInputFiles('public/img/b1.jpg')
    await d.locator('.guidance img').waitFor()
    const opt = d.locator('.keepReceipt')
    assert.equal(await opt.getAttribute('aria-pressed'), 'false')
    if (!retry) await opt.click()
    await d.locator('.consent input').check()
    await d.locator('button.primary.wide').last().click()
    if (retry) {
      await d.locator('.refundAction').waitFor()
      assert.equal(await receipt(), null)
      assert.equal(starts.length, 1)
      const button = d.locator('button.primary.wide').last()
      await d.locator('.consent:not(.refundAction) input').check()
      assert.equal(await button.isDisabled(), true)
      await shot('retry')
      await d.locator('.refundAction input').check()
      await button.click()
      await d.locator('a[download^=nep-clothsy]').waitFor({ timeout: 16000 })
      assert.equal(starts.length, 2)
      assert.notEqual(starts[0].run, starts[1].run)
      assert.equal(await receipt(), null)
    } else {
      await d.locator('.receipt button').waitFor({ timeout: 16000 })
      assert.equal(available, 0)
      const rows = await receipt()
      assert.equal(rows.length, 1)
      assert.deepEqual(Object.keys(rows[0]).sort(), ['count', 'expires', 'index', 'run'])
      assert.equal(rows[0].run, starts[0].run)
      await p.reload({ waitUntil: 'networkidle', timeout: 34000 })
      const resume = d.locator('.resumePreview')
      await resume.waitFor()
      assert.equal(await d.locator('img').count(), 0)
      assert.equal(polls.length, 1)
      await shot('recover')
      await resume.locator('button.primary').click()
      await resume.locator('a[download]').waitFor()
      assert.equal(starts.length, 1)
      assert.deepEqual(polls, ['opaque-provider-job', starts[0]])
      assert.ok(
        await resume.locator('img').evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth > 300
        }),
      )
      const axe = await new AxeBuilder({ page: p })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
      assert.deepEqual(
        axe.violations.map((v) => [v.id, v.nodes[0].target]),
        [],
      )
      await resume.locator('button.link').click()
      assert.equal(await receipt(), null)
      await p.reload({ waitUntil: 'networkidle', timeout: 34000 })
      assert.equal(await d.count(), 0)
      assert.equal(starts.length, 1)
      assert.equal(polls.length, 2)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      vi ? 'vi' : 'en',
      w,
      retry
        ? 'confirmed failure, fresh consent + explicit retry, no receipt by default'
        : 'opt-in receipt only, reload at zero, no auto-poll, user retrieves and forgets, single start',
    )
  } finally {
    await ctx.close()
  }
}
try {
  for (const retry of [false, true]) await Promise.all([check(false, retry), check(true, retry)])
} finally {
  await browser.close()
}
