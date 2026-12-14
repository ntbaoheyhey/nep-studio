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
    out.set(key, Math.min(9, units))
  }
  return out
}
// A merchant feed must include every size. Only the fictional demo starts with nine units by default.
export function compileFeed(rows, skuList, sizes) {
  const items = approvedStock(rows, skuList, sizes)
  if (items.size !== skuList.length * sizes.length) throw Error('Incomplete stock snapshot')
  return items
}
export function availableUnits(p, label) {
  const row = p?.chart?.find((r) => r.label === label)
  return row ? (row.units ?? 9) : 0
}
