// Exercise the actual forms. No API operation except a synthetic allowance is permitted.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const site = (process.argv[2] || 'http://127.0.0.1:4317/').split('#')[0]
const wk = !!process.env.WEBKIT
const browser = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
async function check(vi, width) {
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    locale: vi ? 'vi-VN' : 'en-US',
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const l = (a, b) => (vi ? b : a)
  const errs = []
  p.setDefaultTimeout(6600)
  p.on('pageerror', (err) => errs.push(err.message))
  await p.route('**/api/**', (r) => {
    if (!r.request().url().endsWith('/api/mode')) errs.push('unexpected endpoint')
    return r.fulfill({ json: { live: true, available: 0, sessionRemaining: 6 } })
  })
  const d = p.locator('dialog[open]')
  const click = (name, root = p) => root.getByRole('button', { name, exact: true }).first().click()
  const close = () => d.locator('.sheethead button').click()
  const pieces = p.locator('.pieces')
  const snap = async (name) => {
    await p.evaluate(() => document.fonts.ready)
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('dialog .content')].every(
            (e) => e.scrollWidth <= e.clientWidth + 1,
          ),
      ),
    )
    await p.screenshot({
      path: 'work/decisions/' + (wk ? 'wk-' : 'ch-') + (vi ? 'vi-' : 'en-') + name + '.jpg',
      quality: 94,
    })
  }
  const select = (name) =>
    d.locator('.tile').filter({ hasText: name }).locator('button').first().click()
  const chat = async (text) => {
    const input = d.locator('form.panelTools input')
    await input.fill(text)
    await input.press('Enter')
    await d.locator('.mine').filter({ hasText: text }).waitFor()
  }
  const shirt = l('Poplin shirt', 'Sơ mi poplin'),
    blazer = l('Evening blazer', 'Blazer đen'),
    knit = l('Soft knit sweater', 'Áo len mỏng'),
    other = l('Single-breasted blazer', 'Blazer một hàng khuy')
  const own = l('Already own', 'Tôi đã có')
  const size = () =>
    d
      .locator('section.fit')
      .filter({ hasText: knit })
      .getByRole('button', { name: 'XS', exact: true })
  const apply = () => click(l('Use this plan', 'Chọn phương án này'), d)
  const submit = () => click(l('Use change', 'Áp dụng'), d)
  const edit = l('Edit plan', 'Sửa lịch')
  const nav = (k) => p.locator('nav [data-section=' + k + ']').click()
  try {
    await p.goto(site + '#studio', { waitUntil: 'networkidle', timeout: 35000 })
    if (vi) await p.locator('header .language').click()
    await p.locator('.call button.primary').click()
    const upload = d.locator('.upload input[aria-label="' + l('Choose photo', 'Chọn ảnh') + '"]')
    await d.locator('.judgeAccess summary').click()
    assert.equal(await upload.count(), 0)
    const code = d.locator('.judgeAccess input')
    await code.fill('fixture')
    await upload.waitFor({ state: 'attached' })
    assert.ok(!(await d.locator('.consent input').isChecked()))
    await code.fill('')
    assert.equal(await upload.count(), 0)
    await close()
    await nav('chat')
    await chat(
      l(
        'Office then dinner, no skirts, no black, under 1.3m',
        'Đi làm rồi ăn tối, không váy, không màu đen, dưới 1,3 triệu',
      ),
    )
    await d
      .locator('.colorSkip')
      .filter({ hasText: l('No black', 'Không đen') })
      .click()
    assert.equal(await d.locator('.colorSkip').count(), 0)
    assert.equal(await d.locator('input[type=number]').first().inputValue(), '1300000')
    assert.equal(
      await d
        .getByRole('button', { name: l('No skirts', 'Không váy'), exact: true })
        .first()
        .getAttribute('aria-pressed'),
      'true',
    )
    await close()
    await nav('chat')
    await chat(
      l(
        'Office with Everyday tee, dinner with Ribbed knit tank',
        'Công sở mặc áo thun cơ bản, hẹn tối mặc áo dệt gân sát nách',
      ),
    )
    await click(l('Pick a piece', 'Chọn một món'), d)
    await click(l('Celebration', 'Dự tiệc'), d)
    await click(edit, d)
    assert.ok(
      !(await d.locator('.chip').allTextContents()).some((s) =>
        s.includes(l('Everyday tee', 'Áo thun cơ bản')),
      ),
    )
    assert.ok(
      (await d.locator('.chip').allTextContents()).some((s) =>
        s.includes(l('Ribbed knit tank', 'Áo dệt gân sát nách')),
      ),
    )
    await apply()
    assert.equal(await p.locator('.switch button').first().innerText(), l('Celebration', 'Dự tiệc'))
    await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
    await nav('chat')
    await chat(
      l(
        'Office then dinner, Ribbed knit tank only for dinner, blazer only for dinner',
        'Đi làm rồi hẹn tối, áo dệt gân sát nách chỉ cho hẹn tối, blazer chỉ cho hẹn tối',
      ),
    )
    assert.match(
      await d.locator('.bubble[role=status]').last().innerText(),
      /two changes|hai lần thay/,
    )
    assert.equal(
      await d
        .getByRole('button', { name: l('Use this plan', 'Chọn phương án này'), exact: true })
        .count(),
      0,
    )
    await click(l('Clear filters & pins', 'Bỏ lọc và ghim'), d)
    await chat(
      l(
        'Office with Ribbed knit tank, Dinner with Poplin shirt',
        'Công sở mặc áo dệt gân sát nách, hẹn tối mặc sơ mi poplin',
      ),
    )
    await d
      .getByRole('button', { name: l('Celebration', 'Dự tiệc'), exact: true })
      .last()
      .click()
    assert.ok(!(await d.locator('.chip').allTextContents()).some((s) => s.includes(shirt)))
    assert.ok(
      await d
        .getByRole('button', { name: l('Use this plan', 'Chọn phương án này'), exact: true })
        .isEnabled(),
    )
    await close()
    await nav('chat')
    await chat(
      l(
        'Office – Ribbed knit tank, Dinner – Poplin shirt under 2m',
        'Công sở – Áo dệt gân sát nách, Hẹn tối – Sơ mi poplin dưới 2 triệu',
      ),
    )
    await chat(l('Dinner: no jacket', 'Hẹn tối: không áo khoác'))
    await chat(l('No red for dinner', 'Không màu đỏ cho hẹn tối'))
    assert.equal(await d.locator('input[type=number]').first().inputValue(), '2000000')
    assert.ok((await d.locator('.bubble[role=status]').last().innerText()).includes(shirt))
    await apply()
    await pieces.getByText(l('Ribbed knit tank', 'Áo dệt gân sát nách'), { exact: true }).waitFor()
    await p.locator('.switch button').last().click()
    await pieces.getByText(shirt, { exact: true }).waitFor()
    assert.equal(await pieces.locator('.rowlink').count(), 2)
    await p.reload({ waitUntil: 'networkidle', timeout: 30000 })
    await nav('chat')
    await chat(
      l(
        'Office to dinner under 2m, add the Evening blazer for dinner',
        'Đi làm rồi ăn tối dưới 2 triệu, thêm blazer đen cho hẹn tối',
      ),
    )
    assert.ok((await d.locator('.bubble[role=status]').last().innerText()).includes(blazer))
    await snap('both-looks')
    await chat(l('Dinner then office', 'Hẹn tối rồi đi làm'))
    assert.ok(
      (await d.locator('.bubble[role=status]').last().innerText()).split('.')[0].includes(blazer),
    )
    await d.locator('.reversePlan').click()
    await click(l('Pick a piece', 'Chọn một món'), d)
    await select(shirt)
    await click(edit, d)
    assert.equal(await d.locator('input[type=number]').first().inputValue(), '2000000')
    assert.ok((await d.innerText()).includes(blazer))
    assert.ok((await d.innerText()).includes(shirt))
    await apply()
    await pieces.getByText(shirt, { exact: true }).waitFor()
    await pieces.locator('.row').filter({ hasText: shirt }).locator('.swap').click()
    await select(knit)
    await submit()
    await pieces.getByText(knit, { exact: true }).waitFor()
    assert.ok(!(await pieces.innerText()).includes(blazer))
    await p.locator('.switch button').last().click()
    await pieces.getByText(blazer, { exact: true }).waitFor()
    await pieces.locator('.row').filter({ hasText: blazer }).locator('.swap').click()
    const cardigan = l('Cropped cardigan', 'Áo len khoác ngắn')
    await select(cardigan)
    await submit()
    await pieces.getByText(cardigan, { exact: true }).waitFor()
    await pieces.locator('.row').filter({ hasText: cardigan }).locator('.swap').click()
    await select(other)
    await submit()
    await pieces.getByText(other, { exact: true }).waitFor()
    assert.equal(await p.locator('.switch button').last().getAttribute('aria-pressed'), 'true')
    await p.locator('.switch button').first().click()
    await pieces.getByText(knit, { exact: true }).waitFor()
    await click(edit)
    assert.equal(await d.locator('input[type=number]').first().inputValue(), '2000000')
    const txt = await d.innerText()
    assert.ok(txt.includes(knit) && txt.includes(other))
    await snap('edit-pins')
    await close()
    const item = () => pieces.locator('button.rowlink').filter({ hasText: knit }).click()
    await item()
    await click(own, d)
    await close()
    await click(l('Find my size', 'Chọn cỡ'))
    await size().click()
    await close()
    await click(l('Saved looks', 'Bộ đã lưu'))
    await d
      .locator('.primary')
      .filter({ hasText: /Save both occasions|Lưu cả hai dịp/ })
      .first()
      .click()
    await d.locator('.savedPlan').waitFor()
    await p.reload({ waitUntil: 'networkidle', timeout: 33000 })
    await click(l('Saved looks', 'Bộ đã lưu'))
    await d
      .locator('.savedPlan')
      .first()
      .getByRole('button', { name: l('Restore plan', 'Mở lại lịch') })
      .first()
      .click()
    await pieces.getByText(knit, { exact: true }).waitFor()
    assert.ok((await pieces.locator('.rowlink').filter({ hasText: knit }).innerText()).includes('XS'))
    await click(l('Find my size', 'Chọn cỡ'))
    assert.equal(await size().getAttribute('aria-pressed'), 'true')
    await size().evaluate((node) => node.scrollIntoView({ block: 'center' }))
    await snap('owned-xs')
    await close()
    await item()
    await click(own, d)
    await close()
    await click(l('Find my size', 'Chọn cỡ'))
    assert.ok(await size().isDisabled())
    assert.equal(await size().getAttribute('aria-pressed'), 'false')
    assert.equal(
      await p.evaluate(() => JSON.parse(localStorage.getItem('nep:selected')).t5),
      undefined,
    )
    assert.deepEqual(errs, [])
    console.log(
      'PASS',
      l('en', 'vi'),
      width,
      'no portrait at zero, access field toggles, round-trip draft, both swap directions, 2m retained, owned t5/XS reload and removal',
    )
  } catch (e) {
    console.error(
      ((await d.count()) ? await d.innerText() : await p.locator('body').innerText()).slice(-690),
    )
    throw e
  } finally {
    await p.close()
  }
}
try {
  for (const [vi, width] of [
    [false, 390],
    [true, 320],
  ])
    await check(vi, width)
} finally {
  await browser.close()
}
