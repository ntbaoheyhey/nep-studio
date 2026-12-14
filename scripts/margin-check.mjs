import { createHash } from 'node:crypto'

// Freeze the terms before collecting outcomes. Keep the digest outside the ledger.
export function inventoryVersion(rows) {
  const entries = rows
    .map(({ sku, size, units, priceVnd }) => [sku, size, units, priceVnd])
    .sort((a, b) =>
      JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0,
    )
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex')
}
export function protocolDigest(data) {
  const {
    seed,
    enrollment,
    feeCents,
    layerCents,
    serviceCents,
    includedLayers,
    returnWindowMs,
    protocol,
  } = data
  const terms = [
    seed,
    enrollment,
    feeCents,
    layerCents,
    serviceCents,
    includedLayers,
    returnWindowMs,
    protocol?.floorCents,
    protocol?.ceilingCents,
    protocol?.effectCents,
    protocol?.fixedAt,
    inventoryVersion(data.stock),
  ]
  return createHash('sha256')
    .update(JSON.stringify(['nep-fixed-margin-v2', ...terms]))
    .digest('hex')
}

// Conservative, fixed-horizon two-sample bound on the difference in means.
// Sum of squared ranges = range² (1/n_control + 1/n_rescue).
export function marginCheck(data, rows, digest) {
  if (!digest) return null
  if (digest !== protocolDigest(data) || !data.protocol) throw Error('Pilot protocol mismatch')
  const { floorCents: low, ceilingCents: high, effectCents: effect, fixedAt } = data.protocol
  if (
    ![low, high, effect, fixedAt].every(Number.isSafeInteger) ||
    fixedAt <= 0 ||
    low > 0 ||
    high <= 0 ||
    high <= low ||
    effect <= 0 ||
    effect > high - low ||
    !Number.isSafeInteger(high - low)
  )
    throw Error('Invalid margin range or effect')
  const width = high - low
  // With at least n people per arm, probability of missing a true effect
  // of effectCents beyond the fee is at most 0.2 under the stated assumptions.
  const requiredPerArm = Math.ceil(
    ((width * (Math.sqrt(Math.log(40)) + Math.sqrt(Math.log(5)))) / effect) ** 2,
  )
  if (!Number.isSafeInteger(requiredPerArm)) throw Error('Invalid margin design')
  const arms = { control: [], rescue: [] }
  for (const row of rows) {
    const cents = Math.round(row.marginBeforeInferenceUSD * 100)
    if (row.enrolled <= fixedAt || !Number.isSafeInteger(cents) || cents < low || cents > high)
      throw Error('Enrollment precedes freeze or margin outside bounds')
    arms[row.arm].push(cents)
  }
  const { control: a, rescue: b } = arms
  const n = a.length,
    m = b.length
  if (n + m !== data.enrollment || Math.min(n, m) < requiredPerArm)
    return { requiredPerArm, intervalUSD: null }
  const mean = (x) => x.reduce((acc, v) => acc + v, 0) / x.length
  const delta = mean(b) - mean(a)
  const half = width * Math.sqrt((Math.log(40) * (1 / n + 1 / m)) / 2)
  return { requiredPerArm, intervalUSD: [(delta - half) / 100, (delta + half) / 100] }
}
