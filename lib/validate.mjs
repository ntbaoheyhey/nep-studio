export const dims = (category) => (category === 'bottom' ? ['waist', 'hips'] : ['chest', 'waist'])
export function photoError(type, size, w, h, person = false) {
  if (!['image/jpeg', 'image/png'].includes(type) || !size) return 'format'
  if (size > 4000000) return 'bytes'
  if (!w || !h || Math.min(w, h) < 320 || w * h > 24000000) return 'resolution'
  if (person ? w / h < 0.38 || w / h > 0.92 : w / h < 0.38 || w / h > 1.55) return 'shape'
  return ''
}
// Same 64x64 pixel test for imported stock and the supplier portal.
export function exposure(data, channels = 4) {
  let edge = 0,
    white = 0,
    ink = 0,
    light = 0
  for (let i = 0; i < 4096; i++) {
    let j = i * channels,
      l = (data[j] + data[j + 1] + data[j + 2]) / 3
    if (i % 64 === 0 || i % 64 === 63 || i < 64 || i >= 4032) {
      edge++
      if (l >= 232) white++
    }
    if (l < 235) ink++
    light += l
  }
  return white / edge < 0.96 ? 'background' : ink < 120 || light / 4096 < 55 ? 'subject' : ''
}
export function parseRange(s) {
  let m = String(s)
    .trim()
    .match(/^(\d{2,3}(?:\.\d)?)\s*[-–]\s*(\d{2,3}(?:\.\d)?)$/)
  if (!m || +m[1] < 30 || +m[2] > 240 || +m[1] >= +m[2]) return null
  return [+m[1], +m[2]]
}
export function validProduct(p, seed = false) {
  const errors = []
  for (const k of ['id', 'brand', 'en', 'vi', 'color', 'material', 'title', 'image'])
    if (!p[k]?.trim()) errors.push(k)
  if (!/^[a-z0-9-]{2,48}$/.test(p.id)) errors.push('id')
  if (!['top', 'bottom', 'outer'].includes(p.category)) errors.push('category')
  if (!['slim', 'regular', 'relaxed'].includes(p.fit)) errors.push('fit')
  if (!Number.isInteger(p.price) || p.price <= 0 || p.price > 1e9) errors.push('price')
  if (!/^#[0-9a-f]{6}$/i.test(p.hex)) errors.push('hex')
  if (!p.title || p.title.length > 120 || p.title.split(/\s+/).length < 5 || !/[a-z]/i.test(p.title))
    errors.push('title')
  try {
    let u = new URL(p.url, seed ? 'https://demo.example' : undefined)
    if (u.protocol !== 'https:' || !u.hostname || u.password || u.username) errors.push('url')
  } catch {
    errors.push('url')
  }
  if (!Number.isInteger(p.formality) || p.formality < 1 || p.formality > 3) errors.push('formality')
  for (let k of ['occasions', 'seasons', 'tags'])
    if (!Array.isArray(p[k]) || !p[k].length || p[k].some((v) => !v.trim())) errors.push(k)
  if (!Array.isArray(p.secondary)) errors.push('secondary')
  if (p.unit !== 'cm' || !Array.isArray(p.chart) || !p.chart.length) errors.push('chart')
  else {
    let labels = new Set()
    for (let row of p.chart) {
      if (
        !row.label ||
        labels.has(row.label) ||
        !Number.isFinite(row.length) ||
        row.length < 15 ||
        row.length > 180
      )
        errors.push('length/size')
      labels.add(row.label)
      for (let k of dims(p.category)) {
        let a = row[k]
        if (
          !Array.isArray(a) ||
          a.length !== 2 ||
          !a.every(Number.isFinite) ||
          !parseRange(a.join('-'))
        )
          errors.push(k)
      }
    }
  }
  return [...new Set(errors)]
}
