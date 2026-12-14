import { byId, catalog } from './catalog.mjs'
import { dims } from './validate.mjs'
export function outsideChart(product, body, label) {
  const size = product.chart.find((row) => row.label === label)
  if (!size) return []
  return dims(product.category)
    .filter(
      (k) => Number(body[k]) > 0 && (Number(body[k]) < size[k][0] || Number(body[k]) > size[k][1]),
    )
    .map((k) => ({ k, value: body[k], range: size[k] }))
}
export function advise(p, body = {}, owned = false) {
  let fields = dims(p.category)
  let missing = fields.filter((f) => !Number(body[f]))
  let rows = p.chart.filter((r) =>
    fields.every((f) => !Number(body[f]) || (body[f] >= r[f][0] && body[f] <= r[f][1])),
  )
  if (!rows.length) return { state: 'conflict', missing }
  if (!owned) rows = rows.filter((r) => r.units !== 0)
  if (!rows.length) return { state: 'conflict', missing, unavailable: true }
  if (missing.length) return { state: 'missing', missing }
  let score = (r) =>
    fields.reduce(
      (sum, k) =>
        sum +
        Math.abs(
          (body[k] - r[k][0]) / (r[k][1] - r[k][0]) -
            ({ slim: 0.75, relaxed: 0.25 }[body.fit] ?? 0.5),
        ),
      0,
    )
  const row = rows.sort((a, b) => score(a) - score(b))[0]
  return {
    state: 'fit',
    row,
    details: fields.map((f) => ({
      field: f,
      range: row[f],
      edge: body[f] >= row[f][1] - 1 ? 'snug' : body[f] <= row[f][0] + 1 ? 'room' : 'ok',
    })),
  }
}
export const unique = (a, b = []) => [...new Set([...a, ...b])]
export const cost = (ids, owned = []) =>
  unique(ids).reduce((s, id) => s + (owned.includes(id) ? 0 : byId[id].price), 0)
export const total = (pair, owned = []) => cost(unique(pair.a, pair.b), owned)
export function oneChange(a, b) {
  if (a[0] !== b[0]) return false
  return a[1] !== b[1] ? a[2] === b[2] : !!a[2] !== !!b[2]
}
export function layers(a, b = []) {
  let common = 0
  while (common < a.length && a[common] === b[common]) common++
  return a.length + b.length - common
}
export function points(ids, occasion, style) {
  const items = ids.map((id) => byId[id])
  const accents = items.filter((p) => p.tags.includes('accent')).length
  const dress = { work: 2, dinner: 2, event: 3, travel: 1, weekend: 1 }[occasion]
  return (
    (accents === 1 ? 6 : accents === 0 ? 4 : 0) +
    2 * new Set(items.map((p) => p.brand)).size +
    items.reduce(
      (s, p) => s + 3 - 2 * Math.abs(p.formality - dress) + (style && p.tags.includes(style) ? 8 : 0),
      0,
    ) -
    (items.length === 3 ? 5 : 0)
  )
}
export function combinations(oc, filters = {}, pins = []) {
  let { weather, body, avoid = [], onlyPants, layer = 'auto', style } = filters
  const items = catalog.filter(
    (p) =>
      p.occasions.includes(oc) &&
      !filters.exclude?.includes(p.id) &&
      (!filters.blazerOnly || p.category !== 'outer' || /blazer/i.test(p.en)) &&
      (!weather || p.seasons.includes(weather)) &&
      !avoid.includes(p.color) &&
      (!onlyPants || !p.en.includes('skirt')) &&
      advise(p, body, filters.owned?.includes(p.id)).state !== 'conflict',
  )
  const group = (c) => items.filter((p) => p.category === c).map((p) => p.id)
  let jackets = layer === 'off' ? [] : group('outer')
  if (layer !== 'on') jackets.unshift(null)
  const result = []
  for (const b of group('bottom'))
    for (const t of group('top'))
      for (const o of jackets) {
        const ids = [b, t, o].filter(Boolean)
        if (pins.every((id) => ids.includes(id))) result.push({ ids, score: points(ids, oc, style) })
      }
  return result
}
export function plan(q = {}) {
  let { first = 'work', second = '', pins = [], owned = [], budget = null, nextPins = [] } = q
  const left = combinations(first, q, pins)
  const right = second
    ? combinations(
        second,
        { ...q, layer: q.nextLayer || (q.layer === 'off' ? 'off' : 'auto') },
        nextPins,
      )
    : [{ ids: [], score: 0 }]
  if (!left.length || !right.length) {
    const relax = {
      body: {},
      pins: [],
      weather: '',
      layer: 'auto',
      nextLayer: 'auto',
      nextPins: [],
      onlyPants: false,
      avoid: [],
    }
    const blocker = Object.keys(relax).find((k) => {
      const test = { ...q, [k]: relax[k] }
      return (
        combinations(first, test, test.pins).length &&
        (!second ||
          combinations(second, { ...test, layer: test.nextLayer || 'auto' }, test.nextPins).length)
      )
    })
    return { error: blocker || 'constraints', options: [] }
  }
  const options = [],
    choices = {}
  const rank = (x, y) =>
    x.spend - y.spend ||
    x.count - y.count ||
    x.steps - y.steps ||
    y.score - x.score ||
    x.key.localeCompare(y.key)
  const retain = (key, o) => {
    const old = choices[key]
    if (!old || old.spend > o.spend) choices[key] = { ...o, ties: 1 }
    else if (old.spend === o.spend)
      choices[key] = { ...(rank(o, old) < 0 ? o : old), ties: old.ties + 1 }
  }
  const cheapest = (xs) =>
    xs
      .map((x) => ({ ...x, spend: cost(x.ids, owned) }))
      .sort(
        (a, b) => a.spend - b.spend || b.score - a.score || a.ids.join().localeCompare(b.ids.join()),
      )[0]?.ids
  const day = cheapest(left),
    night = cheapest(right)
  for (const x of left)
    for (const y of right) {
      const a = x.ids,
        b = y.ids
      const slots = second ? [0, 1, 2].filter((i) => a[i] !== b[i]).length : 0
      const toBuy = unique(a, b).filter((id) => !owned.includes(id))
      const o = {
        a,
        b,
        first,
        second,
        slots,
        spend: cost(toBuy),
        count: toBuy.length,
        score: x.score + y.score,
        steps: layers(a, b),
        key: a.join('-') + '|' + b.join('-'),
      }
      retain('any', o)
      if (second) {
        if (a === day && b === night) choices.independent = o
        retain(slots ? 'distinct' : 'repeat', o)
        const exact = oneChange(a, b)
        if (exact) retain('one', o)
        if (q.repeat ? slots !== 0 : !exact) continue
      }
      options.push(o)
    }
  const common = { choices, baseline: choices.any?.spend, unrestricted: choices.any }
  options.sort(rank)
  if (!options.length) return { ...common, options, error: q.repeat ? 'repeat' : 'change' }
  const good = options.filter((o) => budget == null || budget === '' || o.spend <= budget)
  if (!good.length)
    return {
      ...common,
      options: [],
      error: 'budget',
      min: options[0].spend,
      gap: options[0].spend - budget,
    }
  return { ...common, options: good, min: good[0].spend }
}
export const fold = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')
export function parse(message, context = {}) {
  let s = fold(message.toLowerCase().replace(/\btôi\b/g, ' '))
      .replace(
        /\b(\d+)\s*tr(?:ieu)?\s*(\d{1,3})(?!\d)/g,
        (_, m, f) => String(Number(m) * 1000000 + Number(f.padEnd(6, '0'))) + ' vnd',
      )
      .replace(/(\d)[.,](\d{3})[.,](\d{3})(?!\d)/g, '$1$2$3')
      .replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2'),
    out = {}
  const index = {
    work: /\b(office|work|business|interview|cong so|di lam|hop|phong van|van phong)\b/,
    dinner: /\b(dinner|date|an toi|buoi toi|hen ho|hen|restaurant|supper|night out|toi nay)\b/,
    event: /\b(wedding|tie[c]|party|event|cuoi|le hoi|gala)\b/,
    travel: /\b(vacation|travel|trip|beach|summer|du lich|bien|mua he)\b/,
    weekend: /\b(weekend|brunch|cafe|ca phe|cuoi tuan|di choi|casual)\b/,
  }
  let hits = Object.entries(index)
    .map(([oc, re]) => [
      oc,
      s
        .replace(/cuoi tuan/g, 'weekend')
        .replace(/\btoi (muon|can|thich|co|di)\b/g, '$1')
        .search(re),
    ])
    .filter(([, n]) => n >= 0)
    .sort((x, y) => x[1] - y[1])
  if (hits.length) Object.assign(out, { first: hits[0][0], second: hits[1]?.[0] || '' })
  let m = s.match(
    /(\d+(?:[.,]\d+)?)\s*(trieu|tr|million|m\b|k\b|nghin|ngan|000\s*d|vnd|dong)|\b(\d{5,9})\b/,
  )
  if (m)
    out.budget = m[3]
      ? Number(m[3])
      : Math.round(
          Number(m[1].replace(',', '.')) *
            (/^(tr|m)/.test(m[2]) ? 1e6 : /^(k|ng|000)/.test(m[2]) ? 1000 : 1),
        )
  if (/\b(hot|summer|nong|mua he|warm|beach)\b/.test(s)) out.weather = 'hot'
  else if (/cold|cool|lanh|mua dong/.test(s)) out.weather = 'cool'
  if (
    /(no|without|avoid|skip|never wear|do not wear|don['’]?t (wear|want|like)) (a |any )?skirts?|pants only|trousers only|khong (muon )?(mac )?(chan )?vay|chi (mac )?quan/.test(
      s,
    )
  )
    out.onlyPants = true
  const matches = [],
    excluded = []
  const mentions = catalog
    .flatMap((p) =>
      [p.en, p.vi].flatMap((name) => {
        const label = fold(name),
          at = s.indexOf(label)
        return at >= 0 ? [{ p, at, length: label.length }] : []
      }),
    )
    .sort((a, b) => a.at - b.at || b.length - a.length)
  const excludedSpans = []
  let previous = 0,
    negated = false
  for (const { p, at, length } of mentions) {
    if (at < previous) continue
    const between = s.slice(previous, at).trim()
    const linked = /^(?:(?:,|and|or|nor|va|hoac|cung|&|the|a|an|ao|chiec|cai)\s*)+$/.test(between)
    const direct =
      /\b(?:no|not|without|avoid|skip|exclude|remove|(?:don['’]?t|do not|never) (?:want|wear|include|use|add|show|choose)|khong(?: muon)?(?: chon| mac| dung| lay| them)?|tranh|loai(?: bo)?|bo qua|bo)(?: the| an?| any| chiec| cai)?$/.test(
        between,
      )
    const groupedCategory =
      /\b(?:no|without|skip|avoid|exclude|khong(?: mac| chon)?|bo) (?:skirts?|jackets?|blazers?|vay|chan vay|ao khoac)\s*(?:,|and|or|nor|va|hoac|&)(?: the| a| any)?$/.test(
        between,
      )
    negated = direct || groupedCategory || (linked && negated)
    previous = at + length
    if (negated) {
      if (!excluded.includes(p.id)) excluded.push(p.id)
      excludedSpans.push([at, length])
    } else if (!matches.includes(p.id)) matches.push(p.id)
  }
  for (const [at, length] of excludedSpans)
    s = s.slice(0, at) + ' '.repeat(length) + s.slice(at + length)
  const negativeOuter =
    /\b(?:(?:no|skip|without|avoid|don['’]?t (?:want|wear)) (?:a |any )?(?:blazers?|jackets?|outerwear|layers?|coats?)|(?:khong|tranh|bo) (?:muon )?(?:mac |dung |mang |can )?(?:ao )?(?:khoac|blazer))\b/
  const clauses = s.split(/\b(?:then|roi|sau do)\b/)
  const outerIn = (piece) => /\b(?:blazers?|jackets?|ao khoac)\b/.test(piece)
  if (clauses.length === 2 && out.second && clauses.every(outerIn)) {
    out.layer = negativeOuter.test(clauses[0]) ? 'off' : 'on'
    out.nextLayer = negativeOuter.test(clauses[1]) ? 'off' : 'on'
    if (clauses.some((x) => /blazer/.test(x) && !negativeOuter.test(x))) out.blazerOnly = true
  } else if (negativeOuter.test(s)) out.layer = 'off'
  else if (/\b(?:blazer|jacket|ao khoac)\b/.test(s)) {
    out.layer = 'on'
    if (/\bblazer\b/.test(s)) out.blazerOnly = true
    // Identify an explicit occasion after "only for" or before "only".
    const target = s.match(
      /(?:only (?:at |for |to )?|just for |chi (?:mac )?(?:ao )?(?:blazer |khoac )?(?:luc |khi |cho |vao |di )?)(.+)/,
    )?.[1]
    const suffix = s.match(/(?:blazer|jacket|ao khoac) (?:for |at )?(.+?) only\b/)?.[1]
    const part = target || suffix
    const key = part && Object.entries(index).find(([, pattern]) => pattern.test(part))?.[0]
    if (key && !out.second && context.second && [context.first, context.second].includes(key)) {
      out.first = context.first
      out.second = context.second
    }
    if (key && out.second && [out.first, out.second].includes(key)) {
      out.layer = key === out.first ? 'on' : 'off'
      out.nextLayer = key === out.second ? 'on' : 'off'
    } else if (
      out.second &&
      /(?:blazer|jacket|ao khoac)/.test(s.slice(hits[1][1])) &&
      /(?:then|roi|sau do|den)\b/.test(s)
    ) {
      out.layer = 'off'
      out.nextLayer = 'on'
    }
  }
  if (/minimal|toi gian|don gian/.test(s)) out.style = 'minimal'
  if (/formal|lich su|trang trong/.test(s)) out.style = 'formal'
  if (/no (red|poppy)|khong (mau )?do/.test(s)) out.avoid = ['Poppy', 'Merlot']
  if (/neutral|trung tinh/.test(s))
    out.avoid = catalog.filter((p) => p.tags.includes('accent')).map((p) => p.color)
  if (out.nextLayer === 'on' && out.layer === 'off' && out.second) {
    const later = matches.filter((id) => !excluded.includes(id) && byId[id].category === 'outer')
    if (later.length) out.nextPins = later
  }
  const allowed = matches.filter(
    (id) =>
      !excluded.includes(id) &&
      !(out.onlyPants && byId[id].en.includes('skirt')) &&
      !(out.layer === 'off' && byId[id].category === 'outer'),
  )
  if (allowed.length) out.pins = allowed
  if (excluded.length) out.exclude = excluded
  return out
}
