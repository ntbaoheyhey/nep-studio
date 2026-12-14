import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import fs from 'node:fs'
const origin = process.argv[2] || 'http://127.0.0.1:4317/'
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
const folder = 'work/store-' + (wk ? 'wk' : 'chrome')
fs.mkdirSync(folder, { recursive: true })
const trial = fs.readFileSync('public/img/b1.jpg')
const allErrors = []
try {
  for (const [width, height] of [
    [390, 844],
    [1440, 960],
    [360, 760],
    [320, 640],
    [820, 1050],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      isMobile: width < 760,
      hasTouch: width < 760,
      deviceScaleFactor: width === 390 ? 2 : 1,
      reducedMotion: 'reduce',
    })
    const p = await ctx.newPage(),
      network = []
    p.setDefaultTimeout(5700)
    p.on('pageerror', (x) => allErrors.push(x.message.slice(0, 160)))
    // No physical cameras, customer photos, live credits or production writes.
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => {
            if (!window.__qaCamera) throw new DOMException('Denied', 'NotAllowedError')
            const canvas = document.createElement('canvas')
            canvas.width = 640
            canvas.height = 800
            let x = canvas.getContext('2d')
            x.fillStyle = '#fff'
            x.fillRect(0, 0, 640, 800)
            const preview = new Image()
            preview.src = '/img/b3.jpg'
            await preview.decode()
            x.drawImage(preview, 60, 19, 520, 762)
            let stream = canvas.captureStream(10)
            window.__qaTrack = stream.getVideoTracks()[0]
            setTimeout(() => x.drawImage(preview, 60, 19, 520, 762), 80)
            return stream
          },
        },
      })
    })
    await ctx.route('**/api/*', (r) => {
      const req = r.request(),
        part = req.url().split('/').at(-1)
      if (part === 'mode')
        return r.fulfill({ json: { live: true, available: width === 360 ? 2 : 5 } })
      if (part === 'start') {
        const h = req.headers()
        network.push({
          id: h['x-item'],
          consent: h['x-consent'],
          plan: JSON.parse(h['x-outfit'] || 'null'),
          multi: h['content-type']?.includes('multipart'),
        })
        return r.fulfill({ json: { key: 'mock_' + network.length } })
      }
      if (part === 'poll') return r.fulfill({ body: trial, contentType: 'image/jpeg' })
      return r.fulfill({ json: { ok: true } })
    })
    const btn = (name, r = p) =>
      r.getByRole('button', { name, exact: typeof name === 'string' }).first()
    const click = (name, r = p) => btn(name, r).click()
    const d = p.locator('dialog[open]')
    const shot = async (key, axe = false) => {
      await p.evaluate(() => document.fonts.ready)
      await p.waitForTimeout(130)
      const layout = await p.evaluate(() => [
        innerWidth,
        document.body.scrollWidth,
        document.querySelector('dialog[open] .content')?.scrollWidth || 0,
      ])
      if (layout[0] < Math.max(...layout.slice(1))) allErrors.push([key, width, layout])
      await p.screenshot({ path: folder + '/' + key + width + '.jpg', quality: 90 })
      if (axe && width === 390) {
        let audit = await new AxeBuilder({ page: p })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze()
        for (const x of audit.violations)
          allErrors.push([key, x.id, x.nodes[0].target, x.nodes.length])
      }
    }
    let status = 'load'
    try {
      await p.goto(origin, { waitUntil: 'networkidle', timeout: 35000 })
      assert.equal(await p.locator('.shopItem').count(), 18)
      await shot('grid', true)
      await click('Tops')
      assert.equal(await p.locator('.shopItem').count(), 6)
      await click('Save Ribbed knit tank')
      await click('Saved pieces')
      assert.equal(await p.locator('.shopItem').count(), 1)
      await click('Ribbed knit tank')
      await p.locator('.detailFrame').waitFor()
      await p
        .locator('.detailFrame img')
        .first()
        .evaluate(async (img) => {
          await img.decode()
          if (!img.naturalWidth) throw Error('Unloaded product image')
        })
      await shot('item', true)
      status = 'item'
      await click('M')
      await click('Add to bag')
      await d.locator('.bagRow').waitFor()
      await shot('bag', true)
      assert.match(await d.innerText(), /390.000/)
      await click('Increase quantity', d)
      assert.match(await d.innerText(), /780.000/)
      await click('Decrease quantity', d)
      await click('Close', d)
      await click(/Mix & match/)
      await p.locator('.closet').waitFor()
      await shot('camera', true)
      status = 'photos'
      const file = p.locator('input[aria-label="Upload garments"]')
      if (width === 390) {
        await click('Take a photo')
        await p.locator('[role=alert]').waitFor()
        assert.match(await p.locator('[role=alert]').innerText(), /Camera unavailable/)
        if (!wk) {
          await p.evaluate(() => (window.__qaCamera = true))
          await click('Take a photo')
          await p.locator('.shutter:enabled').waitFor()
          await shot('shutter')
          const assertShutter = async () => {
            const shutter = await p.locator('.shutter').boundingBox()
            const bar = await p.locator('.crumbs').boundingBox()
            assert.ok(
              shutter.y >= bar.y + bar.height &&
                shutter.y + shutter.height <= p.viewportSize().height,
              'shutter visible',
            )
          }
          await assertShutter()
          await p.locator('nav [data-section=catalog]').click()
          await p.locator('.finder').waitFor({ state: 'detached' })
          assert.equal(await p.evaluate(() => window.__qaTrack.readyState), 'ended')
          await click('Close', d)
          await p.setViewportSize({ width: 568, height: 320 })
          await click('Take a photo')
          await p.locator('.shutter:enabled').waitFor()
          await p.waitForTimeout(180)
          await assertShutter()
          await shot('landscape')
          await click('Capture photo')
          await p.setViewportSize({ width, height })
          await p.locator('.ownedCards').waitFor()
          assert.equal(await p.evaluate(() => window.__qaTrack.readyState), 'ended')
          await click('Remove photo 1')
        }
        await file.setInputFiles(['public/img/b1.jpg', 'public/img/o1.jpg', 'public/img/b3.jpg'])
        await p.getByText(/at most two/).waitFor()
        assert.equal(await p.locator('.ownedCards').count(), 0)
      }
      await file.setInputFiles('public/img/b3.jpg')
      await p.locator('.slotCopy select').first().selectOption('jeans')
      assert.equal(await p.locator('.ownedCards article').count(), 1)
      await click('See outfit')
      await p.locator('.outfitCheck').waitFor()
      await shot('single')
      const solo = p.locator('.soloDay')
      await solo.locator('summary').click()
      await solo.locator('input').first().check()
      assert.ok(await p.locator('.outfitCheck > button.primary').isDisabled())
      await solo.locator('select').selectOption('dinner')
      assert.ok(await p.locator('.outfitCheck > button.primary').isEnabled())
      await solo.locator('select').selectOption('work')
      assert.ok(await p.locator('.outfitCheck > button.primary').isDisabled())
      assert.equal(network.length, 0)
      await file.setInputFiles('public/img/o2.jpg')
      await p.locator('.slotCopy select').nth(1).selectOption('skirt')
      assert.equal(await p.locator('.ownedCards button.primary').count(), 2)
      assert.equal(await btn('Use both pieces').count(), 0)
      await p.locator('.slotCopy select').nth(1).selectOption('cardigan')
      await shot('two', true)
      await click('Use both pieces')
      await p.locator('.flatCombo.trio').waitFor()
      await p.locator('.dressOverride input').waitFor()
      const detail = p.locator('.suitability')
      await detail.locator('summary').click()
      assert.ok(await detail.locator('input').first().isChecked())
      await detail.locator('input').first().uncheck()
      await detail.locator('summary').click()
      assert.ok(await p.locator('.outfitCheck > button.primary').isEnabled())
      await shot('combo', true)
      if (width === 360) {
        assert.match(await p.locator('.capNote').innerText(), /Only 2/)
        await p.locator('.creditQuote summary').click()
        assert.match(await p.locator('.creditQuote').innerText(), /Short by 1/)
        await p.locator('.creditQuote summary').click()
      }
      await click(/^Jeans/, p.locator('.pairChoices'))
      assert.equal(await p.locator('.flatCombo img').count(), 2)
      await click(/^Both/, p.locator('.pairChoices'))
      assert.equal(await p.locator('.flatCombo img').count(), 3)
      assert.equal(network.length, 0)
      if (width === 390) {
        status = 'render'
        await click(/Try this outfit on me · 3/)
        await d.waitFor()
        await shot('consent', true)
        assert.equal(await d.locator('.accessories').count(), 0)
        await d.locator('input[aria-label="Choose photo"]').setInputFiles('public/img/b1.jpg')
        await d
          .getByText(/Change photo/)
          .first()
          .waitFor()
        assert.equal(network.length, 0)
        assert.ok(await btn(/Try full outfit/, d).isDisabled())
        await d.locator('input[type=checkbox]').check()
        await click(/Try full outfit/, d)
        await d.getByText('Download outfit', { exact: true }).waitFor({ timeout: 20000 })
        assert.deepEqual(
          network.map((n) => n.id),
          ['wardrobe', 't1', 'wardrobe'],
        )
        assert.ok(network[0].multi && network[2].multi)
        assert.ok(
          network.every(
            (x, i) =>
              x.plan.limit === 3 &&
              x.plan.step === i &&
              x.plan.run === network[0].plan.run &&
              x.consent === 'adult-rights-review90',
          ),
        )
        assert.ok(await btn('Add to bag', d).isVisible())
        await click('Close', d)
        await p.locator('.suitability summary').click()
        const blocked = p.locator('.suitability fieldset').nth(1).locator('input').nth(1)
        await blocked.check()
        await p.locator('.dressOverride input').waitFor()
        await p.locator('.outfitCheck > button.primary').click()
        await d.getByText('Download outfit', { exact: true }).waitFor()
        assert.equal(await btn('Add to bag', d).count(), 0)
        await click('Back to wardrobe', d)
        await blocked.uncheck()
        await p.locator('.outfitCheck > button.primary').click()
        assert.ok(await btn('Add to bag', d).isVisible())
        assert.equal(network.length, 3)
        await click('Return to product', d)
        await p.locator('.detailFrame').waitFor()
        assert.equal(await btn('M').getAttribute('aria-pressed'), 'true')
        await click('Shopping bag')
        assert.equal(await d.locator('.bagRow').count(), 1)
        await click('Close', d)
        await click(/Mix & match/)
      }
      status = 'return'
      await click('Remove photo 1')
      assert.equal(await p.locator('.ownedCards article').count(), 1)
      await click('Remove photo 1')
      await click('VI')
      await shot('camvi')
      await p.locator('.crumbs button').click()
      await p.locator('.detailFrame').waitFor()
      await shot('itemvi')
      await p.locator('.crumbs button').click()
      await p.locator('.itemGrid').waitFor()
      await shot('gridvi')
      assert.equal(await p.locator('.shopItem').count(), 1)
      await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
      await click('Giỏ hàng')
      assert.equal(await d.locator('.bagRow').count(), 1)
      await click('Xóa Áo dệt gân sát nách', d)
      await d.getByText('Giỏ của bạn đang trống').waitFor()
      console.log('PASS', width, 'mock steps', network.length)
    } catch (e) {
      console.log('FAIL', width, status, e.message.slice(0, 430), allErrors.slice(0, 8))
      await shot('failed')
      console.log((await p.locator('body').innerText()).slice(-410))
      throw e
    } finally {
      await ctx.close()
    }
  }
  console.log('layout, script and axe failures', JSON.stringify(allErrors))
  assert.deepEqual(allErrors, [])
} finally {
  await browser.close()
}
