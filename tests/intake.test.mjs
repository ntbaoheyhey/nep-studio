import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { sign, generateKeyPairSync } from 'node:crypto'
import { byId } from '../lib/catalog.mjs'
import { handle } from '../lib/provider.mjs'
import {
  digestSubmission,
  reviewBytes,
  decideSubmission,
  sizingVersion,
} from '../scripts/merchant-decision.mjs'
test('Only authenticated decisions release the 40-place inbox; review produces a stock candidate, never raw supplier photos', async () => {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync('drizzle/0000_jobs.sql', 'utf8'))
  const DB = {
    prepare: (q) => ({
      bind: (...a) => ({
        first: async () => sql.prepare(q).get(...a),
        run: async () => ({ meta: sql.prepare(q).run(...a) }),
      }),
    }),
  }
  const origin = 'https://demo.example'
  const upload = async () => {
    const data = new FormData()
    data.set(
      'product',
      JSON.stringify({ ...byId.t1, url: origin + '/t1', _decision: { state: 'approved' } }),
    )
    data.set(
      'image',
      new Blob([readFileSync('public/img/t1.jpg')], { type: 'image/jpeg' }),
      'test.jpg',
    )
    data.set('confirmed', 'yes')
    return handle(
      new Request(origin + '/api/brand', {
        method: 'POST',
        headers: { origin, 'x-nep': '1', cookie: 'nep_sid=' + 'b'.repeat(36) },
        body: data,
      }),
      { DB },
    )
  }
  const first = await upload()
  assert.equal(first.status, 200)
  const { id } = await first.json()
  const row = sql.prepare('SELECT * FROM submissions WHERE id=?').get(id)
  assert.equal(JSON.parse(row.product)._decision, undefined)
  for (let i = 1; i < 40; i++)
    sql
      .prepare('INSERT INTO submissions VALUES(?,?,?,?)')
      .run('item' + i, Date.now(), row.product, row.jpeg)
  assert.equal((await upload()).status, 429)
  const { publicKey, privateKey } = generateKeyPairSync('ed25519'),
    pub = publicKey.export({ type: 'spki', format: 'pem' })
  const receipt = {
    id,
    digest: digestSubmission(row),
    decision: 'approved',
    sizingVersion: sizingVersion(byId.t1),
    units: [9, 9, 0, 9, 9, 9, 9],
  }
  receipt.signature = sign(null, reviewBytes(receipt), privateKey).toString('base64')
  await assert.rejects(decideSubmission(DB, { ...receipt, decision: 'rejected' }, pub), /Unverified/)
  assert.equal((await upload()).status, 429)
  const outdated = { ...receipt, sizingVersion: 'stale' }
  outdated.signature = sign(null, reviewBytes(outdated), privateKey).toString('base64')
  await assert.rejects(decideSubmission(DB, outdated, pub), /version mismatch/)
  const proposal = JSON.parse(row.product)
  proposal.chart[0].waist[1]++
  sql.prepare('UPDATE submissions SET product=? WHERE id=?').run(JSON.stringify(proposal), id)
  const mismatch = {
    ...receipt,
    digest: digestSubmission({ ...row, product: JSON.stringify(proposal) }),
  }
  mismatch.signature = sign(null, reviewBytes(mismatch), privateKey).toString('base64')
  await assert.rejects(decideSubmission(DB, mismatch, pub), /version mismatch/)
  sql.prepare('UPDATE submissions SET product=? WHERE id=?').run(row.product, id)
  const result = await decideSubmission(DB, receipt, pub)
  assert.match(result.snapshot, /"sku": "t1"/)
  assert.doesNotMatch(result.snapshot, /image|brand|jpeg|signature|https:/)
  assert.equal((await upload()).status, 200)
  await assert.rejects(decideSubmission(DB, receipt, pub))
  sql.close()
})
