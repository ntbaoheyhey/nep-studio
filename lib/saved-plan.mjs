import { byId, occasions } from './catalog.mjs'
import { oneChange } from './engine.mjs'

// Persist catalogue choices only. Never copy the raw query, messages, measurements or image state.
export function snapshotPlan(look, q = {}, side = 'a') {
  if (
    !look ||
    typeof look.first !== 'string' ||
    typeof look.second !== 'string' ||
    look.first === look.second ||
    !Object.hasOwn(occasions, look.first) ||
    !Object.hasOwn(occasions, look.second)
  )
    return null
  for (const [items, occasion] of [
    [look.a, look.first],
    [look.b, look.second],
  ]) {
    if (
      !Array.isArray(items) ||
      ![2, 3].includes(items.length) ||
      !items.every(
        (id, i) =>
          typeof id === 'string' &&
          byId[id]?.category === ['bottom', 'top', 'outer'][i] &&
          byId[id].occasions.includes(occasion),
      )
    )
      return null
  }
  const repeat = look.a.join('-') === look.b.join('-')
  if (!repeat && !oneChange(look.a, look.b)) return null
  const filters = { repeat }
  if (
    q?.budget != null &&
    q.budget !== '' &&
    Number.isFinite(Number(q.budget)) &&
    Number(q.budget) >= 0
  )
    filters.budget = Number(q.budget)
  for (const field of ['onlyPants', 'blazerOnly', 'noOuter'])
    if (q?.[field] === true) filters[field] = true
  for (const [field, allowed] of Object.entries({
    layer: ['on', 'off', 'auto'],
    nextLayer: ['on', 'off', 'auto'],
    style: ['formal', 'minimal'],
    weather: ['hot', 'cool'],
  })) {
    if (allowed.includes(q?.[field])) filters[field] = q[field]
  }
  for (const field of ['pins', 'nextPins', 'exclude', 'avoid']) {
    if (Array.isArray(q?.[field]))
      filters[field] = [
        ...new Set(
          q[field].filter(
            (v) =>
              typeof v === 'string' &&
              (field === 'avoid' ? Object.values(byId).some((p) => p.color === v) : !!byId[v]?.id),
          ),
        ),
      ].sort()
  }
  for (const date of [look.first, look.second]) {
    const colors = q.avoidByOccasion?.[date]
    if (Array.isArray(colors) && colors.length) {
      filters.avoidByOccasion ??= {}
      filters.avoidByOccasion[date] = [
        ...new Set(colors.filter((color) => Object.values(byId).some((p) => p.color === color))),
      ].sort()
    }
    const skip = q.excludeByOccasion?.[date]
    if (Array.isArray(skip) && skip.length) {
      filters.excludeByOccasion ??= {}
      filters.excludeByOccasion[date] = [
        ...new Set(skip.filter((id) => typeof id === 'string' && byId[id]?.id === id)),
      ].sort()
    }
  }
  const { a, b, first, second } = look
  return { a, b, first, second, filters, side: side === 'b' ? 'b' : 'a' }
}
export const savedKey = (entry) =>
  JSON.stringify([entry.a, entry.b, entry.first, entry.second, entry.filters])
