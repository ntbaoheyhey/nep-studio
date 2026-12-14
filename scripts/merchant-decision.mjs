// Private operator adapter. It is deliberately not imported by any public route.
import { createHash, verify, createPublicKey } from 'node:crypto'
import { catalog, sizes } from '../lib/catalog.mjs'
import { prepareSnapshot } from './stock-review.mjs'

export const digestSubmission = (row) =>
  createHash('sha256')
    .update(row.id)
    .update('\n')
    .update(String(row.created))
    .update('\n')
    .update(row.product)
    .update('\n')
    .update(new Uint8Array(row.jpeg))
    .digest('hex')
export const sizingVersion = (item) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        item.id,
        item.brand,
        item.category,
        item.unit,
        item.fit,
        item.price,
        item.chart.map((row) => [row.label, row.chest, row.waist, row.hips, row.length]),
      ]),
    )
    .digest('hex')
export const reviewBytes = (review) =>
  Buffer.from(
    JSON.stringify([
      review.id,
      review.digest,
      review.decision,
      review.units || null,
      review.sizingVersion || null,
      review.sku || null,
      review.stockVersion || null,
    ]),
  )

export const stockRows = () =>
  catalog.flatMap((p) =>
    p.chart.map(({ label, units }) => ({ sku: p.id, size: label, units, approved: true })),
  )
export function stockVersion(rows, sku) {
  const ordered = rows
    .filter((row) => !sku || row.sku === sku)
    .map(({ sku, size, units }) => [sku, size, units])
    .sort((a, b) => a[0].localeCompare(b[0]) || sizes.indexOf(a[1]) - sizes.indexOf(b[1]))
  return createHash('sha256').update(JSON.stringify(ordered)).digest('hex')
}
// An approval can change only the signed SKU. Rebase over the latest complete
// feed, preserving concurrent approvals for other SKUs and rejecting stale ones.
export function mergeReviewedStock(rows, review, publicKey) {
  if (
    review.decision !== 'approved' ||
    !verify(
      null,
      reviewBytes(review),
      createPublicKey(publicKey),
      Buffer.from(review.signature, 'base64'),
    )
  )
    throw Error('Unverified review')
  const item = catalog.find((p) => p.id === review.sku)
  if (!item || review.sizingVersion !== sizingVersion(item))
    throw Error('Reviewed sizing version mismatch')
  if (review.stockVersion !== stockVersion(rows, item.id)) throw Error('Stale stock approval')
  if (!Array.isArray(review.units) || review.units.length !== sizes.length)
    throw Error('Expected one quantity per size')
  const updated = rows.map((row) =>
    row.sku === item.id ? { ...row, units: review.units[sizes.indexOf(row.size)] } : { ...row },
  )
  return {
    rows: updated,
    baseVersion: stockVersion(rows),
    nextVersion: stockVersion(updated),
    snapshot: prepareSnapshot(updated),
  }
}
// Pass a private D1 binding and a reviewer public key pinned independently of the request.
// A review only emits a proposed stock file. Production publication requires a separate release.
export async function decideSubmission(db, review, publicKey) {
  if (
    !['approved', 'rejected'].includes(review.decision) ||
    !verify(
      null,
      reviewBytes(review),
      createPublicKey(publicKey),
      Buffer.from(review.signature, 'base64'),
    )
  )
    throw Error('Unverified review')
  const row = await db
    .prepare('SELECT id,created,product,jpeg FROM submissions WHERE id=?')
    .bind(review.id)
    .first()
  if (!row || digestSubmission(row) !== review.digest)
    throw Error('Review does not match pending submission')
  const submission = JSON.parse(row.product)
  if (submission._decision) throw Error('Submission already reviewed')
  let change = null
  if (review.decision === 'approved') {
    const item = catalog.find((p) => p.id === submission.id && p.brand === submission.brand)
    if (!item || item.category !== submission.category || item.price !== submission.price)
      throw Error('Manual catalogue onboarding required')
    if (
      !Array.isArray(submission.chart) ||
      review.sizingVersion !== sizingVersion(item) ||
      sizingVersion(submission) !== review.sizingVersion
    )
      throw Error('Reviewed sizing version mismatch')
    if (!Array.isArray(review.units) || review.units.length !== sizes.length)
      throw Error('Expected one quantity per size')
    if (item.id !== review.sku) throw Error('Reviewed SKU mismatch')
    mergeReviewedStock(stockRows(), review, publicKey)
    const {
      id,
      digest,
      decision,
      units,
      signature,
      sku,
      stockVersion,
      sizingVersion: reviewedSizing,
    } = review
    change = {
      id,
      digest,
      decision,
      units: [...units],
      signature,
      sku,
      stockVersion,
      sizingVersion: reviewedSizing,
    }
  }
  const status = { state: review.decision, digest: review.digest, decidedAt: Date.now() }
  const result = await db
    .prepare('UPDATE submissions SET product=? WHERE id=? AND product=? AND created=? AND jpeg=?')
    .bind(
      JSON.stringify({ ...submission, _decision: status }),
      row.id,
      row.product,
      row.created,
      row.jpeg,
    )
    .run()
  if (result.meta.changes !== 1) throw Error('Concurrent review')
  return { state: review.decision, change }
}
