import { byId } from './catalog.mjs'
// Opt-in receipts retain the queue position and only public item IDs still to
// try. A receipt cannot contain an image, personal garment ID, access key or URL.
export const receiptName = 'nep:receipt-v1'
export const lifetime = 30 * 60 * 1000
export function validReceipts(list, now = Date.now()) {
  if (!Array.isArray(list)) return []
  return list
    .flatMap((x) => {
      if (
        !x ||
        typeof x.run !== 'string' ||
        !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(x.run) ||
        !Number.isInteger(x.count) ||
        x.count < 1 ||
        x.count > 6 ||
        !Number.isInteger(x.index) ||
        x.index < 0 ||
        x.index >= x.count ||
        !Number.isSafeInteger(x.expires) ||
        x.expires <= now ||
        x.expires > now + lifetime
      )
        return []
      const tail =
        Array.isArray(x.tail) &&
        x.tail.length > 0 &&
        x.tail.length === x.count - x.index - 1 &&
        x.tail.every((id) => typeof id === 'string' && byId[id]?.id === id)
          ? x.tail
          : null
      return [
        { run: x.run, count: x.count, index: x.index, expires: x.expires, ...(tail ? { tail } : {}) },
      ]
    })
    .slice(0, 6)
}
function write(list) {
  if (list.length) sessionStorage.setItem(receiptName, JSON.stringify(list))
  else sessionStorage.removeItem(receiptName)
}
export function forgetReceipts() {
  try {
    write([])
  } catch {}
}
export function readReceipts() {
  try {
    const raw = sessionStorage.getItem(receiptName)
    if (!raw) return []
    const safe = validReceipts(JSON.parse(raw))
    write(safe)
    return safe
  } catch {
    forgetReceipts()
    return []
  }
}
export function rememberStep(position) {
  const old = readReceipts()
  const rows = validReceipts([
    { ...position, expires: Date.now() + lifetime },
    ...old.filter((x) => x.run !== position.run || x.index !== position.index),
  ])
  if (!rows.length) return false
  try {
    write(rows)
    setTimeout(readReceipts, lifetime + 30)
    return true
  } catch {
    return false
  }
}
