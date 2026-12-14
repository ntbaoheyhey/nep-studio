import { wardrobeTypes } from './wardrobe.mjs'
// This catalogue is deliberately independent of the two-occasion apparel planner.
// Accessories are user-supplied experimental items, never added automatically.
export const extras = {
  scarf: {
    en: 'Scarf',
    vi: 'Khăn quàng',
    title: 'Scarf draped around the neck over the current outfit',
  },
  belt: { en: 'Belt', vi: 'Thắt lưng', title: 'Belt worn around the waist over the current outfit' },
  hat: { en: 'Hat', vi: 'Mũ', title: 'Hat worn on the head with the current outfit' },
  bag: { en: 'Bag', vi: 'Túi', title: 'Shoulder bag worn over one shoulder with the current outfit' },
  glasses: { en: 'Glasses', vi: 'Kính', title: 'Glasses worn on the face with the current outfit' },
}
export const stepId = (step) => (typeof step === 'string' ? step : step.id)
export const prefix = (steps, n) => steps.slice(0, n).map(stepId).join('-')
export function makeQueue(products, addons = []) {
  const rank = { bottom: 0, top: 1, outer: 2 }
  const items = [...products].sort((a, b) => (rank[a.category] ?? 3) - (rank[b.category] ?? 3))
  return [...items.map((x) => (x.personal ? x : x.id)), ...addons]
}
export function progressOf(steps, cache) {
  const completed = []
  for (const [i] of steps.entries()) {
    const row = cache[prefix(steps, i + 1)]
    if (!row?.file) break
    completed.push(row)
  }
  return { completed, remaining: steps.length - completed.length }
}
export function addOnForm(person, step) {
  if (!step.file || !Object.hasOwn(step.personal ? wardrobeTypes : extras, step.kind))
    throw Error('INVALID_ACCESSORY')
  const fd = new FormData()
  fd.append('person', person, 'previous.jpg')
  fd.append('item', step.file, 'piece.jpg')
  fd.append('kind', step.kind)
  return fd
}
