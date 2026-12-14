// Optional local A/B check. Give the two production preview URLs in baseline, candidate order.
// Use fresh contexts and alternate the order to limit cache and startup bias.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const pair = process.argv.slice(2)
assert.equal(pair.length, 2)
for (const url of pair) assert.ok(['127.0.0.1', 'localhost'].includes(new URL(url).hostname))
const browser = await chromium.launch({ channel: 'chrome' })
async function check(url, width) {
  const ctx = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: 'en-US',
    isMobile: width === 390,
    deviceScaleFactor: width === 390 ? 2 : 1,
    reducedMotion: 'reduce',
  })
  try {
    const p = await ctx.newPage()
    const c = await ctx.newCDPSession(p)
    await c.send('Network.enable')
    await c.send('Network.setCacheDisabled', { cacheDisabled: true })
    await c.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 60,
      downloadThroughput: 1250000,
      uploadThroughput: 500000,
      connectionType: 'cellular4g',
    })
    await c.send('Emulation.setCPUThrottlingRate', { rate: 3 })
    await p.addInitScript(() => {
      window.perf = { shift: 0 }
      new PerformanceObserver((entries) => {
        for (const item of entries.getEntries())
          if (!item.hadRecentInput) window.perf.shift += item.value
      }).observe({ type: 'layout-shift', buffered: true })
      new PerformanceObserver((entries) => {
        window.perf.lcp = Math.round(entries.getEntries().at(-1).startTime)
      }).observe({ type: 'largest-contentful-paint', buffered: true })
      // A ready allowance means the application has mounted and shown the mock response.
      const rendered = new MutationObserver(() => {
        if (document.querySelector('.shopTitle')?.innerText.includes('2 left')) {
          rendered.disconnect()
          document.fonts.ready.then(() =>
            requestAnimationFrame(() => (window.perf.settled = Math.round(performance.now()))),
          )
        }
      })
      rendered.observe(document, { subtree: true, childList: true, characterData: true })
    })
    await p.route('**/api/**', (r) =>
      r.request().url().endsWith('/mode')
        ? r.fulfill({ json: { live: true, available: 2, sessionRemaining: 6 } })
        : r.abort(),
    )
    await p.goto(url, { waitUntil: 'networkidle' })
    await p.waitForFunction(() => window.perf.settled && window.perf.lcp)
    const record = await p.evaluate(() => {
      const assets = [
        ...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource'),
      ].filter((item) => !item.name.includes('/api/'))
      const total = (re) =>
        assets.filter((item) => re.test(item.name)).reduce((s, e) => s + e.encodedBodySize, 0)
      return {
        ...window.perf,
        fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime),
        bytes: total(/./),
        fonts: total(/\.woff2$/),
        js: total(/\.js$/),
      }
    })
    return { width, build: pair.indexOf(url) ? 'candidate' : 'baseline', ...record }
  } finally {
    await ctx.close()
  }
}
try {
  const results = []
  for (let i = 0; i < 7; i++) {
    for (const width of [390, 1366]) {
      for (const url of i % 2 ? [...pair].reverse() : pair) {
        const row = await check(url, width)
        console.log(JSON.stringify(row))
        results.push(row)
      }
    }
  }
  for (const width of [390, 1366])
    for (const build of ['baseline', 'candidate']) {
      const rows = results.filter((r) => r.width === width && r.build === build)
      const median = (key) =>
        rows.map((r) => r[key]).sort((a, b) => a - b)[Math.floor(rows.length / 2)]
      console.log(
        'Median',
        width,
        build,
        JSON.stringify(
          Object.fromEntries(
            ['bytes', 'fonts', 'js', 'fcp', 'lcp', 'settled', 'shift'].map((k) => [k, median(k)]),
          ),
        ),
      )
    }
} finally {
  await browser.close()
}
