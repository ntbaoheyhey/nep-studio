import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { reconcile } from '../scripts/retailer-review.mjs'
const sample = () => JSON.parse(readFileSync('docs/retailer-fixture.json', 'utf8'))
test('Reconcile retained purchases against frozen SKUs, size, returns and provider invoice including nonbuyers', () => {
  const data = sample()
  const r = reconcile(data)
  assert.equal(r.enrollment, 6)
  assert.equal(r.commercialSignal, 'insufficient data')
  assert.equal(r.billed, 3)
  const group = data.roster[0].arm
  assert.equal(r.results[group].validRetainedRate, 1 / r.results[group].n)
  assert.equal(r.results[group].afterInference, (48 - 0.36) / r.results[group].n)
  data.orders[0].returned = true
  data.totals.returns++
  assert.equal(reconcile(data).results[group].validRetainedRate, 0)
  assert.doesNotMatch(JSON.stringify(r), /token|shopper_|order-/)
})
test('Reject nonreconciled money, stock, assignments, duplicated rows and immature windows', () => {
  for (const change of [
    (x) => x.usage.pop(),
    (x) => x.roster.pop(),
    (x) => x.orders.pop(),
    (x) => x.totals.salesCents++,
    (x) => x.totals.refundsCents++,
    (x) => x.totals.billed++,
    (x) => (x.orders[0].line = x.orders[1].line),
    (x) => (x.usage[2].step = x.usage[1].step),
    (x) => (x.stock[0].units = 0),
    (x) => x.stock[1].priceVnd++,
    (x) => (x.orders[0].token = 'absent'),
    (x) => (x.roster[2].closed = x.roster[2].exposed + 1),
  ]) {
    const x = sample()
    change(x)
    assert.throws(() => reconcile(x))
  }
})
test('Merchant fee includes inference, vendor covers billed layers, last delivery controls return cutoff', () => {
  const data = sample()
  const first = reconcile(data)
  data.layerCents *= 2
  const next = reconcile(data)
  assert.equal(first.merchantDeltaNetOfFeeUSD, next.merchantDeltaNetOfFeeUSD)
  assert.equal(first.vendorContributionUSD, 63.64)
  assert.ok(next.vendorContributionUSD < first.vendorContributionUSD)
  data.orders[0].deliveredAt = data.roster[0].closed - 10
  assert.throws(() => reconcile(data), /return window/)
})
test('Reject a missing unsold size even when invoices and orders reconcile', () => {
  const data = sample()
  data.stock.pop()
  assert.throws(() => reconcile(data), /Incomplete frozen inventory/)
})
test('Reconcile independent COGS, shipping and return processing cost totals', () => {
  for (const key of ['costCents', 'shippingCents', 'returnCostCents']) {
    const data = sample()
    data.orders[0][key] += 10000
    assert.throws(() => reconcile(data), /Reconcile store totals/)
  }
})
test('External Ed25519 attestation binds each order and layer to its actual assignment', async () => {
  const { sign, generateKeyPairSync } = await import('node:crypto')
  const { attributionBytes } = await import('../scripts/retailer-review.mjs')
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const verifier = publicKey.export({ type: 'spki', format: 'pem' })
  const x = sample()
  x.synthetic = false
  assert.throws(() => reconcile(x), /Unauthenticated/)
  x.signature = sign(null, attributionBytes(x), privateKey).toString('base64')
  assert.equal(reconcile(x, verifier).authenticated, true)
  x.orders[0].token = x.roster[1].token
  assert.throws(() => reconcile(x, verifier), /Unauthenticated/)
})
