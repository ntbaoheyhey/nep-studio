import { plan, unique, total } from './engine.mjs'
export function paths(o) {
  return [...new Set([o.a, o.b].flatMap((arr) => arr.map((_, i) => arr.slice(0, i + 1).join('-'))))]
}
export function excluding(look, q, id, cache = {}) {
  const next = { ...q, exclude: unique(q.exclude || [], [id]) }
  if ([...(q.pins || []), ...(q.nextPins || [])].includes(id)) return { error: 'locked' }
  const search = plan(next)
  if (!search.options.length) return { error: search.error, gap: search.gap, minimum: search.min }
  const best = search.options[0],
    after = unique(best.a, best.b),
    before = unique(look.a, look.b)
  const keys = paths(best)
  return {
    next,
    best,
    kept: keys.filter((k) => cache[k]).length,
    steps: keys.length,
    delta: best.spend - total(look, q.owned),
    drop: before.filter((i) => !after.includes(i) && !q.owned?.includes(i)),
    add: after.filter((i) => !before.includes(i) && !q.owned?.includes(i)),
  }
}
export function previewReport(ids, cache) {
  return {
    kind: 'nep-local-review-v1',
    timings:
      'wall-clock ms per completed request, including queue and poll but excluding user review',
    layers: ids.flatMap((sku, i) => {
      const row = cache[ids.slice(0, i + 1).join('-')]
      return row
        ? [
            {
              sku,
              ms: row.ms,
              assessment:
                row.assessment === 'acceptable' || row.assessment === 'problem'
                  ? row.assessment
                  : 'unrated',
            },
          ]
        : []
    }),
  }
}
