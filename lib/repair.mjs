import { byId } from './catalog.mjs'
import { advise, total, plan, unique } from './engine.mjs'
import { dims } from './validate.mjs'

// Keep the identity and position of every unaffected piece, including reused ones.
export function replacement(old, next) {
  const changed = new Map()
  for (const key of ['a', 'b']) {
    if (old[key].length !== next[key].length) return
    for (const [i, id] of old[key].entries()) {
      const other = next[key][i]
      if (id === other) continue
      if (changed.has(id) && changed.get(id) !== other) return
      changed.set(id, other)
    }
  }
  if (changed.size !== 1) return
  const [from, to] = [...changed][0]
  if (
    unique(next.a, next.b).includes(from) ||
    unique(old.a, old.b).includes(to) ||
    byId[from].category !== byId[to].category
  )
    return
  return { from, to }
}
export function nearest(product, body) {
  const keys = dims(product.category).filter((k) => Number(body[k]))
  return product.chart
    .map((r) => {
      const errors = keys
        .map((k) => ({
          k,
          value: +body[k],
          low: r[k][0],
          high: r[k][1],
          miss: Math.max(0, r[k][0] - body[k], body[k] - r[k][1]),
        }))
        .filter((x) => x.miss > 0)
      return { label: r.label, errors, distance: errors.reduce((sum, e) => sum + e.miss, 0) }
    })
    .sort((a, b) => a.distance - b.distance)[0]
}
export function recover(look, q, ranked) {
  if (!look || q.first !== look.first || (q.second || '') !== (look.second || '')) return null
  const before = total(look, q.owned),
    body = q.body || {}
  const short = q.budget == null || q.budget === '' ? 0 : Math.max(0, before - q.budget)
  const wrong = unique(look.a, look.b).filter(
    (id) => advise(byId[id], body, q.owned?.includes(id)).state === 'conflict',
  )
  if (!short && !wrong.length) return null
  const fixed = new Set(unique(q.pins || [], q.nextPins || []))
  const search = ranked || plan(q)
  const changes = []
  for (let o of search.options) {
    const swap = replacement(look, o)
    if (!swap || fixed.has(swap.from)) continue
    const pending = unique(o.a, o.b).some(
      (id) => advise(byId[id], body, q.owned?.includes(id)).state === 'missing',
    )
    changes.push({
      ...swap,
      option: o,
      delta: o.spend - before,
      pending,
      fit: advise(byId[swap.to], body, q.owned?.includes(swap.to)),
    })
  }
  return {
    before,
    short,
    wrong,
    locked: wrong.filter((id) => fixed.has(id)),
    changes,
    alternative: search.options[0],
    gap: search.gap,
    error: search.error,
    evidence: wrong.map((id) => ({
      id,
      unavailable: !!advise(byId[id], body, q.owned?.includes(id)).unavailable,
      ...nearest(byId[id], body),
    })),
  }
}
