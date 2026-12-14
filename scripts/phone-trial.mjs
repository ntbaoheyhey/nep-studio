// Offline analysis only. One row per preassigned task, even after a failure or abandonment.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
function requireRow(condition) {
  if (!condition) throw Error('Incomplete or inconsistent trial ledger')
}
export function phoneTrial(rows, enrolled) {
  requireRow(Array.isArray(rows) && rows.length === enrolled && enrolled > 0)
  const ids = new Set()
  const scores = ['identity', 'shape', 'color', 'previous']
  for (const r of rows) {
    requireRow(
      typeof r.caseId === 'string' && /^[a-zA-Z0-9_-]{6,48}$/.test(r.caseId) && !ids.has(r.caseId),
    )
    ids.add(r.caseId)
    requireRow(
      r.consented === true &&
        r.physicalPhone === true &&
        r.live === true &&
        typeof r.cold === 'boolean' &&
        ['automatic', 'reviewed'].includes(r.mode),
    )
    requireRow(
      ['success', 'failure', 'abandoned', 'capped'].includes(r.outcome) &&
        Number.isInteger(r.planned) &&
        r.planned >= 1 &&
        r.planned <= 6,
    )
    requireRow(
      ['en', 'vi'].includes(r.language) &&
        typeof r.understood === 'boolean' &&
        Number.isFinite(r.discoveryMs) &&
        r.discoveryMs >= 0,
    )
    if (r.outcome !== 'success') continue
    requireRow(
      Number.isFinite(r.elapsedMs) && r.elapsedMs > 0 && r.independentReview === true && r.scores,
    )
    for (const k of scores)
      requireRow(
        k === 'previous' && r.planned === 1
          ? r.scores[k] === 'na'
          : ['pass', 'fail'].includes(r.scores[k]),
      )
  }
  const summarize = (group) => {
    const success = group.filter((r) => r.outcome === 'success')
    const times = success.map((r) => r.elapsedMs).sort((a, b) => a - b)
    const percentile = (q) => (times.length < 20 ? null : times[Math.ceil(q * times.length) - 1])
    const ratings = Object.fromEntries(
      scores.map((k) => {
        const eligible = success.filter((r) => r.scores[k] !== 'na')
        return [
          k,
          {
            assessed: eligible.length,
            passed: eligible.filter((r) => r.scores[k] === 'pass').length,
          },
        ]
      }),
    )
    return {
      assigned: group.length,
      completed: success.length,
      failed: group.filter((r) => r.outcome === 'failure').length,
      abandoned: group.filter((r) => r.outcome === 'abandoned').length,
      capped: group.filter((r) => r.outcome === 'capped').length,
      medianMs: percentile(0.5),
      p90Ms: percentile(0.9),
      p95Ms: percentile(0.95),
      ratings,
    }
  }
  const groups = {}
  for (const mode of ['automatic', 'reviewed'])
    for (const cold of [true, false])
      for (const depth of [1, 2, 3, 4, 5, 6]) {
        const group = rows.filter((x) => x.mode === mode && x.cold === cold && x.planned === depth)
        if (group.length)
          groups[mode + '-' + (cold ? 'cold' : 'reused') + '-' + depth] = summarize(group)
      }
  return {
    enrolled,
    groups,
    discovery: Object.fromEntries(
      ['vi', 'en'].map((lang) => {
        const group = rows.filter((r) => r.language === lang)
        return [
          lang,
          {
            assigned: group.length,
            understoodWithin90s: group.filter((x) => x.understood && x.discoveryMs <= 90000).length,
          },
        ]
      }),
    ),
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(
    JSON.stringify(
      phoneTrial(JSON.parse(readFileSync(process.argv[2], 'utf8')), Number(process.argv[3])),
      null,
      2,
    ),
  )
}
