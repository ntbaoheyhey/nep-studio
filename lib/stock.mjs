export function approvedStock(rows, skuList, sizes) {
  const out = new Map()
  for (const { sku, size, units, approved } of rows) {
    const key = sku + '/' + size
    if (
      !skuList.includes(sku) ||
      !sizes.includes(size) ||
      !Number.isSafeInteger(units) ||
      units < 0 ||
      out.has(key)
    )
      throw Error('Invalid stock snapshot')
    if (approved !== true) throw Error('Manual approval required')
    out.set(key, units)
  }
  return out
}
// A merchant feed must include every size. Only the fictional demo starts with nine units by default.
export function compileFeed(rows, skuList, sizes) {
  const items = approvedStock(rows, skuList, sizes)
  if (items.size !== skuList.length * sizes.length) throw Error('Incomplete stock snapshot')
  return items
}
export function stockUnits(p, label) {
  const row = p?.chart?.find((r) => r.label === label)
  return row ? (row.units ?? 9) : 0
}

// The nine-unit limit belongs to the demo cart, never to the merchant stock feed.
export function availableUnits(p, label) {
  return Math.min(9, stockUnits(p, label))
}
