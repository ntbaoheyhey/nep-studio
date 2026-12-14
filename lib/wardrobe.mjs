// Owned garments remain in memory. Only a selected, confirmed combination can reach Clothsy.
export const wardrobeTypes = {
  tee: {
    category: 'top',
    en: 'T-shirt',
    vi: 'Áo thun',
    title: 'Short sleeve crew neck T-shirt worn as a closed pullover',
  },
  shirt: {
    category: 'top',
    en: 'Shirt',
    vi: 'Sơ mi',
    title: 'Collared button-up shirt worn closed as the main top',
  },
  knit: {
    category: 'top',
    en: 'Sweater',
    vi: 'Áo len',
    title: 'Long sleeved crew neck sweater worn as a pullover',
  },
  tank: {
    category: 'top',
    en: 'Tank top',
    vi: 'Áo sát nách',
    title: 'Sleeveless fitted tank top worn as a pullover',
  },
  trousers: {
    category: 'bottom',
    en: 'Trousers',
    vi: 'Quần dài',
    title: 'Full length trousers worn at the natural waist',
  },
  jeans: {
    category: 'bottom',
    en: 'Jeans',
    vi: 'Quần jeans',
    title: 'Full length denim jeans worn at the natural waist',
  },
  skirt: {
    category: 'bottom',
    en: 'Skirt',
    vi: 'Chân váy',
    title: 'Skirt worn at the natural waist following the pictured length',
  },
  shorts: {
    category: 'bottom',
    en: 'Shorts',
    vi: 'Quần ngắn',
    title: 'Short pants worn above the knee at the natural waist',
  },
  jacket: {
    category: 'outer',
    en: 'Jacket',
    vi: 'Áo khoác',
    title: 'Long sleeve jacket worn open as an outer layer',
  },
  blazer: {
    category: 'outer',
    en: 'Blazer',
    vi: 'Blazer',
    title: 'Long sleeve lapel blazer worn open over the existing top',
  },
  cardigan: {
    category: 'outer',
    en: 'Cardigan',
    vi: 'Áo khoác len',
    title: 'Long sleeve knitted cardigan worn open as an outer layer',
  },
}
export const ranks = { bottom: 0, top: 1, outer: 2 }
export function validPair(product, owned) {
  if (!product || !Array.isArray(owned) || owned.length < 1 || owned.length > 2) return false
  const categories = [product.category, ...owned.map((x) => wardrobeTypes[x.kind]?.category)]
  return (
    categories.every((c) => Object.hasOwn(ranks, c)) && new Set(categories).size === categories.length
  )
}
export function outfitPlan(queue, limit, run) {
  return { run, limit, steps: queue.map((x) => (typeof x === 'string' ? x : 'own:' + x.kind)) }
}
export function validatePlan(plan, items, step, sku) {
  if (!plan || !/^[0-9a-f-]{36}$/.test(plan.run) || !Array.isArray(plan.steps)) return false
  const { steps, limit } = plan
  if (
    steps.length > 3 ||
    steps.length < 2 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > steps.length ||
    !Number.isInteger(step) ||
    step < steps.length - limit ||
    steps[step] !== sku
  )
    return false
  let prior = -1,
    anchors = 0
  for (const key of steps) {
    if (typeof key !== 'string') return false
    const personal = key.startsWith('own:')
    const row = personal ? wardrobeTypes[key.slice(4)] : items[key]
    if (!personal) anchors++
    if (!row || !Object.hasOwn(ranks, row.category) || ranks[row.category] <= prior) return false
    prior = ranks[row.category]
  }
  return anchors === 1
}
export function sampleSwatch(rgba, width, height) {
  // Estimate from central garment pixels, discarding pixels close to the corner backdrop.
  let buckets = new Map(),
    samples = 0
  const corner = [0, width - 1, (height - 1) * width, width * height - 1]
  const background = [0, 1, 2].map((k) => corner.reduce((a, i) => a + rgba[i * 4 + k] / 4, 0))
  for (let y = Math.floor(height * 0.1); y < height * 0.9; y++) {
    for (let x = Math.floor(width * 0.17); x < width * 0.83; x++) {
      const i = (y * width + x) * 4
      const rgb = [rgba[i], rgba[i + 1], rgba[i + 2]]
      if (rgba[i + 3] < 128 || Math.hypot(...rgb.map((v, k) => v - background[k])) < 27) continue
      const key = rgb.map((v) => v >> 5).join('')
      const b = buckets.get(key) || [0, 0, 0, 0]
      for (let k = 0; k < 3; k++) b[k] += rgb[k]
      b[3]++
      samples++
      buckets.set(key, b)
    }
  }
  const best = Array.from(buckets.values()).sort((a, b) => b[3] - a[3])[0]
  if (samples < width * height * 0.025 || !best) return null
  return (
    '#' +
    best
      .slice(0, 3)
      .map((n) =>
        Math.round(n / best[3])
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}
export function colorNote(a, b) {
  if (!a || !b) return 'unknown'
  const rgb = (h) =>
    h
      .slice(1)
      .match(/../g)
      .map((v) => parseInt(v, 16))
  const light = (a) => {
    const [r, g, b] = rgb(a)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  if (Math.abs(light(a) - light(b)) > 92) return 'contrast'
  if (Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) < 60) return 'tonal'
  const neutral = (x) => Math.max(...rgb(x)) - Math.min(...rgb(x)) < 35
  return neutral(a) || neutral(b) ? 'base' : 'accent'
}
// Size correction replaces the existing line and never buys another unit.
export function replaceVariant(cart, source, size, units) {
  if (!cart.includes(source) || source.size === size || !size) return cart
  const target = cart.find((r) => r.sku === source.sku && r.size === size)
  if ((target?.qty || 0) + source.qty > units) return cart
  if (target)
    return cart
      .filter((r) => r !== source)
      .map((r) => (r === target ? { ...r, qty: r.qty + source.qty } : r))
  return cart.map((r) => (r === source ? { ...r, size } : r))
}
export function addLine(cart, sku, size) {
  const match = cart.find((x) => x.sku === sku && x.size === size)
  return match
    ? cart.map((x) => (x === match ? { ...x, qty: Math.min(9, x.qty + 1) } : x))
    : [...cart, { sku, size, qty: 1 }]
}
export async function localGarment(file) {
  if (
    !file ||
    !file.size ||
    file.size > 20000000 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
    throw Error('FORMAT')
  const pic = await createImageBitmap(file).catch(() => null)
  if (!pic) throw Error('FORMAT')
  try {
    if (Math.min(pic.width, pic.height) < 320 || pic.width * pic.height > 50000000)
      throw Error('SIZE')
    const scale = Math.min(1, 1500 / Math.max(pic.width, pic.height)),
      w = Math.round(pic.width * scale),
      h = Math.round(pic.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(w, Math.ceil(h * 0.55), 320)
    canvas.height = Math.max(h, Math.ceil(w * 0.8), 320)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(pic, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
    const sample = document.createElement('canvas')
    sample.width = 64
    sample.height = 64
    const thumb = sample.getContext('2d')
    thumb.drawImage(canvas, 0, 0, 64, 64)
    const hex = sampleSwatch(thumb.getImageData(0, 0, 64, 64).data, 64, 64)
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.93))
    if (!blob || blob.size > 4e6) throw Error('SIZE')
    const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
    const fingerprint = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join(
      '',
    )
    return { fingerprint, hex, file: blob }
  } finally {
    pic.close()
  }
}
export function typeGarment(data, kind) {
  const spec = wardrobeTypes[kind]
  if (!spec) throw Error('TYPE')
  return { ...data, ...spec, kind, id: 'my_' + kind + '_' + data.fingerprint, personal: true }
}
