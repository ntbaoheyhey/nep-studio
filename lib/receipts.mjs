// Opt-in recovery stores only a short-lived random queue position. Polls also
// require the server's HttpOnly session. Images, SKU data and keys stay out.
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
      return [{ run: x.run, count: x.count, index: x.index, expires: x.expires }]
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
