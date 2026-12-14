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
      !filters.excludeByOccasion?.[oc]?.includes(p.id) &&
      (!filters.blazerOnly || p.category !== 'outer' || /blazer/i.test(p.en)) &&
      (!weather || p.seasons.includes(weather)) &&
      !avoid.includes(p.color) &&
      !filters.avoidByOccasion?.[oc]?.includes(p.color) &&
      (!onlyPants || !p.en.includes('skirt')) &&
      advise(p, body, filters.owned?.includes(p.id)).state !== 'conflict',
  )
  const group = (c) => items.filter((p) => p.category === c).map((p) => p.id)
  let jackets = filters.noOuter || layer === 'off' ? [] : group('outer')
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
  if (!options.length) {
    const onlyTop = (ids, other) =>
      ids.some((id) => byId[id]?.category === 'top' && q.excludeByOccasion?.[other]?.includes(id))
    const doubleChange =
      !q.repeat &&
      (onlyTop(pins, second) || onlyTop(nextPins, first)) &&
      ((q.layer === 'off' && q.nextLayer === 'on') || (q.layer === 'on' && q.nextLayer === 'off'))
    return { ...common, options, error: doubleChange ? 'twoChanges' : q.repeat ? 'repeat' : 'change' }
  }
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
  let s = fold(
      message
        .toLowerCase()
        .replaceAll('\u0001', ' ')
        .replace(/\btôi\b/g, ' '),
    )
      .replace(/\s+/g, ' ')
      .replace(/\bcuoi tuan\b/g, 'weekend')
      .replace(
        /\b(\d+)\s*tr(?:ieu)?\s*(\d{1,3})(?!\d)/g,
        (_, m, f) => String(Number(m) * 1000000 + Number(f.padEnd(6, '0'))) + ' vnd',
      )
      .replace(/(\d)[.,](\d{3})[.,](\d{3})(?!\d)/g, '$1$2$3')
      .replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2'),
    out = {}
  const index = {
    work: /\b(office|work|business|interview|cong so|di lam|cuoc hop|di hop|hop sang|hop chieu|meeting|phong van|van phong)\b/,
    dinner: /\b(dinner|date|an toi|buoi toi|hen ho|hen|restaurant|supper|night out|toi nay)\b/,
    event: /\b(wedding|tiec|party|event|celebration|cuoi|le hoi|gala)\b/,
    travel: /\b(vacation|travel|trip|beach|summer|du lich|bien|mua he)\b/,
    weekend: /\b(weekend|brunch|cafe|ca phe|cuoi tuan|di choi|casual)\b/,
  }
  const occasionsIn = (text) =>
    Object.entries(index)
      .map(([oc, re]) => [oc, text.search(re)])
      .filter(([, n]) => n >= 0)
      .sort((x, y) => x[1] - y[1])
  const hits = occasionsIn(s)
  // In a follow-up, "for dinner" refines the dinner side of the current plan.
  function bind(occasion) {
    if (
      occasion &&
      !out.second &&
      context.second &&
      [context.first, context.second].includes(occasion)
    ) {
      out.first = context.first
      out.second = context.second
    }
    return occasion && [out.first, out.second].includes(occasion) ? occasion : undefined
  }
  if (hits.length) Object.assign(out, { first: hits[0][0], second: hits[1]?.[0] || '' })
  // A date-qualified amendment retains both appointments. A bare single
  // occasion or "just dinner" can still replace the previous schedule.
  const amendment =
    hits.length === 1 &&
    context.second &&
    [context.first, context.second].includes(hits[0][0]) &&
    !/\b(?:only one|just dinner|chi mot dip|chi an toi)\b/.test(s) &&
    (/\b(?:no|not|skip|without|only for|avoid|exclude|add|for|at|khong|bo qua|khi|cho|tranh|them|mac)\b/.test(
      s,
    ) ||
      /[:–—]/.test(s))
      ? bind(hits[0][0])
      : undefined
  const dateOf = (at, end) => {
    const left = s
      .slice(0, at)
      .split(/[,;.!?]|\b(?:then|roi|sau do)\b/)
      .at(-1)
    const right = s.slice(end).split(/[,;.!?]|\b(?:then|roi|sau do|but|nhung)\b/)[0]
    const before = occasionsIn(left)
    return bind(
      (/^\s*(?:only |chi )?(?:at|for|cho|khi|vao|luc)\b/.test(right)
        ? occasionsIn(right)[0]?.[0]
        : null) ||
        (before.length === 1 &&
        (/[:–—-]/.test(left) ||
          (hits.length >= 2 &&
            /\b(without|no|avoid|skip|exclude|khong|tranh|bo qua)\b/.test(left) &&
            /\b(red|poppy|merlot|do|black|den|white|trang|blue|xanh|navy|green|brown|nau|neutral|trung tinh)\b/.test(
              s.slice(at, end),
            )))
          ? before[0][0]
          : null) ||
        amendment,
    )
  }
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
  // Read list negation up to the last clause boundary. A positive verb starts
  // a new instruction, so "skip X but add Y" never excludes Y.
  const modifiers =
    /\b(?:the|my|an?|any|chiec|cai|nhung|mau|blue|navy|black|ivory|cream|green|white|pink|brown|dark|light|xanh|duong|den|nau|trang|hong|pale|sky|plain|long sleeved|sage|grey|gray|beige|olive|sand|copper|indigo|espresso|bone|taupe|bright|burgundy)\b/g
  const negative =
    /\b(?:no|not|without|avoid|skip|exclude|remove|neither|(?:don['’]?t|do not|never) (?:want|wear|include|use|add|show|like|choose)|khong(?: muon)?(?: chon| mac| dung| lay| them| thich| can)?|tranh|loai(?: bo)?|bo qua|bo)(?: ao)?$/
  // Mask the full colour phrase before folding coordinated prohibitions.
  const red = /\b(?:red|poppy|merlot|mau do|do tuoi|do)\b/g
  const plain = (text) =>
    text.replace(/[-–‑]/g, ' ').replace(modifiers, ' ').replace(/\s+/g, ' ').trim()
  const isNegative = (text) =>
    /\u0001(?:\s*(?:,|and|or|nor|va|hoac|&))+$/.test(plain(text)) ||
    negative.test(
      plain(text)
        .replace(/ ao$/, '')
        .replace(
          /(?: (?:skirts?|shorts?|jeans?|cardigans?|quan short|quan dui|quan ngan|quan jeans?|jackets?|blazers?|vay|chan vay|ao khoac|red|poppy|merlot|do|\u0001)\s*(?:,|and|or|nor|va|hoac|&)\s*)+$/,
          '',
        ),
    )
  const matches = [],
    excluded = []
  const searchable = s.replace(/[-–‑]/g, ' ')
  const mentions = catalog
    .flatMap((p) =>
      [p.en, p.vi].flatMap((name) => {
        const label = fold(name).replace(/-/g, ' ')
        return Array.from(
          searchable.matchAll(
            new RegExp('\\b' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'),
          ),
          (match) => ({ p, at: match.index, length: label.length }),
        )
      }),
    )
    .sort((a, b) => a.at - b.at || b.length - a.length)
  const excludedSpans = []
  let lastTarget
  let previous = 0,
    negated = false
  for (const [i, { p, at, length }] of mentions.entries()) {
    if (at < previous) continue
    const between = s.slice(previous, at)
    const linked = /^(?:(?:,|and|or|nor|va|hoac|cung|&|ao)\s*)+$/.test(plain(between))
    negated =
      isNegative(between) ||
      isNegative(
        plain(between)
          .replace(/\b(?:red|poppy|merlot|do)\s*$/, '')
          .trim(),
      ) ||
      (linked && negated)
    previous = at + length
    if (
      mentions[i + 1] &&
      /\b(?:swap|switch|replace|change|doi|thay)(?: the| ao)?\s*$/.test(between) &&
      /^\s*(?:with|for|to|sang|thanh|bang|lay)\b/.test(s.slice(previous, mentions[i + 1].at))
    ) {
      excludedSpans.push([at, length])
      continue
    }
    const tail = s
      .slice(previous, mentions[i + 1]?.at)
      .split(/[,;.!?]|\b(?:then|roi|sau do|but|nhung)\b/)[0]
    const suffix = /^\s*(?:(?:only|just|chi)\s+)?(?:for|at|to|during|cho|khi|luc|vao|di)\b/.test(
      plain(tail),
    )
      ? occasionsIn(tail)[0]?.[0]
      : undefined
    const lead = between.split(/[,;.!?]|\b(?:then|roi|sau do)\b/).at(-1)
    const leadOccasions = occasionsIn(lead)
    const scopedBefore =
      leadOccasions.length === 1 &&
      (/[-–—:·]/.test(lead) ||
        /\b(without|no|avoid|skip|khong|tranh)\b/.test(lead) ||
        /\b(?:with|wear|mac|mang|them|add)\b/.test(lead) ||
        /\b(?:for|at|cho|khi|luc|vao)\b/.test(lead) ||
        (hits.length === 2 &&
          at > hits[1][1] &&
          /\b(?:then|roi|sau do|den|to)\b/.test(s.slice(0, at))))
    const target = bind(
      suffix || (scopedBefore ? leadOccasions[0][0] : linked ? lastTarget : undefined),
    )
    lastTarget = target
    if (negated) {
      if (target && out.second) {
        out.excludeByOccasion ??= {}
        out.excludeByOccasion[target] = unique(out.excludeByOccasion[target] || [], [p.id])
      } else if (!excluded.includes(p.id)) excluded.push(p.id)
      excludedSpans.push([at, length])
      continue
    }
    const exclusive =
      target &&
      out.second &&
      (/^\s*(?:only|just|chi)\b/.test(tail) ||
        /\bonly\s*$/.test(tail) ||
        /\b(?:only|just|chi)(?:\s+(?:wear|use|add|mac|dung|them|the|ao))*\s*$/.test(lead))
    if (exclusive) {
      const other = target === out.first ? out.second : out.first
      out.excludeByOccasion ??= {}
      out.excludeByOccasion[other] = unique(out.excludeByOccasion[other] || [], [p.id])
    }
    matches.push({ id: p.id, target })
  }
  for (const [at, length] of excludedSpans)
    s = s.slice(0, at) + '\u0001'.padEnd(length) + s.slice(at + length)
  if (
    /\b(?:pants only|trousers only|chi (?:mac )?quan)\b/.test(s) ||
    [...s.matchAll(/\b(?:skirts?|(?:chan )?vay)\b/g)].some((m) => isNegative(s.slice(0, m.index)))
  )
    out.onlyPants = true
  // Catalogue classes are recognized even when no exact SKU is named.
  for (const match of s.matchAll(
    /\b(?:shorts?|quan (?:shorts?|dui|ngan)|jeans?|quan jeans?|quan bo|cardigans?|ao len khoac|trench(?: coat)?s?)\b/g,
  )) {
    if (!isNegative(s.slice(0, match.index))) continue
    const family = /short|dui|ngan/.test(match[0])
      ? 'shorts'
      : /jean|quan bo/.test(match[0])
        ? 'jeans'
        : /trench/.test(match[0])
          ? 'trench'
          : 'cardigan'
    const date = dateOf(match.index, match.index + match[0].length)
    for (const item of catalog.filter(
      (x) =>
        x.en.toLowerCase().split(' ').includes(family) &&
        (family !== 'shorts' || x.category === 'bottom'),
    )) {
      if (date && out.second) {
        out.excludeByOccasion ??= {}
        out.excludeByOccasion[date] = unique(out.excludeByOccasion[date] || [], [item.id])
      } else if (!excluded.includes(item.id)) excluded.push(item.id)
    }
  }
  // Resolve each outerwear reference locally. A correction about the second
  // occasion can contain only one date, while the existing plan contains two.
  const outerTerms = [...s.matchAll(/\b(?:blazers?|jackets?|outerwear|layers?|coats?|ao khoac)\b/g)]
  const outerRules = []
  for (const m of outerTerms) {
    const before = s.slice(0, m.index)
    const after = s.slice(m.index + m[0].length)
    const lead = before.split(/[,;.!?]|\b(?:then|roi|sau do|but|nhung)\b/).at(-1)
    const tail = after.split(/[,;.!?]|\b(?:then|roi|sau do|but|nhung|and|va)\b/)[0]
    const post = occasionsIn(tail)[0]?.[0]
    const pre = occasionsIn(lead)
    const negativeLayer =
      isNegative(before) || /\bkhong (?:muon )?(?:mang|can)(?: ao)?$/.test(lead.trim())
    // Bare "Office then dinner, no jacket" applies to the entire plan.
    const linked =
      pre.length === 1 &&
      (/\b(?:with|wear|wearing|for|at|cho|khi|luc|vao|mac|them|mang)\b/.test(lead) ||
        (hits.length > 1 && (outerTerms.length > 1 || m.index > hits[1][1])))
    const explicit =
      post ||
      (linked &&
      (!negativeLayer || outerTerms.length > 1 || /\b(?:for|at|cho|khi|luc|vao)\b/.test(lead))
        ? pre[0][0]
        : null)
    const target = bind(
      dateOf(m.index, m.index + m[0].length) ||
        explicit ||
        (hits.length === 1 && context.second && matches.some((x) => x.target === hits[0][0])
          ? hits[0][0]
          : null),
    )
    outerRules.push({ target, on: !negativeLayer, blazer: m[0].startsWith('blazer') })
  }
  // The names of coats and cardigans need not contain the word "jacket".
  for (const match of matches) {
    if (
      byId[match.id].category === 'outer' &&
      !excluded.includes(match.id) &&
      match.target &&
      !outerRules.some((rule) => rule.target === match.target)
    )
      outerRules.push({ target: match.target, on: true, blazer: false })
  }
  if (outerRules.length) {
    const scoped = out.second && outerRules.some((rule) => rule.target)
    if (scoped) {
      for (const [occasion, field] of [
        [out.first, 'layer'],
        [out.second, 'nextLayer'],
      ]) {
        const local = outerRules.filter((rule) => rule.target === occasion)
        const general = outerRules.filter((rule) => !rule.target)
        const rules = local.length ? local : general
        const requiredElsewhere = outerRules.some(
          (rule) => rule.target && rule.target !== occasion && rule.on,
        )
        out[field] = rules.length
          ? rules.every((r) => r.on)
            ? 'on'
            : 'off'
          : requiredElsewhere
            ? 'off'
            : context[field] || 'auto'
      }
    } else out.layer = outerRules.every((rule) => rule.on) ? 'on' : 'off'
    if (outerRules.some((r) => r.blazer && r.on) && (out.layer === 'on' || out.nextLayer === 'on'))
      out.blazerOnly = true
  }
  if (/minimal|toi gian|don gian/.test(s)) out.style = 'minimal'
  if (/formal|lich su|trang trong/.test(s)) out.style = 'formal'
  function avoidColors(colors, target) {
    if (out.second && target) {
      out.avoidByOccasion ??= {}
      out.avoidByOccasion[target] = unique(out.avoidByOccasion[target] || [], colors)
    } else out.avoid = unique(out.avoid || [], colors)
  }
  const colourNames = [
    [red, ['Poppy', 'Merlot']],
    [/\b(?:black|den)\b/g, ['Black']],
    [/\b(?:white|trang)\b/g, ['Bone', 'Ivory', 'Cream']],
    [/\b(?:navy|xanh than)\b/g, ['Navy']],
    [/\b(?:blue|xanh duong|xanh lam|xanh(?! than| la))\b/g, ['Sky', 'Denim', 'Indigo', 'Navy']],
    [/\b(?:green|xanh la)\b/g, ['Olive', 'Sage']],
    [/\b(?:brown|nau)\b/g, ['Espresso', 'Copper']],
    [/\b(?:cream|kem)\b/g, ['Cream']],
    [/\b(?:ivory|kem nga)\b/g, ['Ivory']],
    [/\b(?:indigo|cham)\b/g, ['Indigo']],
    [/\b(?:olive|o liu)\b/g, ['Olive']],
    [/\b(?:sage)\b/g, ['Sage']],
    [/\b(?:sand|beige)\b/g, ['Sand']],
    [/\b(?:denim)\b/g, ['Denim', 'Indigo']],
  ]
  for (const [pattern, colors] of colourNames) {
    for (const m of s.matchAll(pattern)) {
      const beforeColor = s.slice(0, m.index)
      const group = beforeColor.replace(
        /\b(?:black|den|blue|navy|green|xanh|white|trang|nau|brown)\b(?=\s*(?:and|or|va|hoac|,))/g,
        'red',
      )
      if (isNegative(group)) avoidColors(colors, dateOf(m.index, m.index + m[0].length))
    }
  }
  for (const m of s.matchAll(/\b(?:neutral|trung tinh)\b/g))
    avoidColors(
      catalog.filter((p) => p.tags.includes('accent')).map((p) => p.color),
      dateOf(m.index, m.index + m[0].length),
    )
  for (const { id, target } of matches) {
    const item = byId[id]
    if (excluded.includes(id) || (out.onlyPants && item.en.includes('skirt'))) continue
    const later =
      !!out.second &&
      (target === out.second ||
        (item.category === 'outer' && out.nextLayer === 'on' && out.layer === 'off'))
    if (item.category === 'outer' && (later ? out.nextLayer : out.layer) === 'off') continue
    const field = later ? 'nextPins' : 'pins'
    out[field] = unique(out[field] || [], [id])
  }
  if (
    hits.length === 1 &&
    context.second &&
    (out.onlyPants || out.avoid || excluded.length || out.layer === 'off') &&
    /\b(?:for|at|to|cho|khi|luc|vao)\b/.test(s)
  )
    bind(hits[0][0])
  if (out.layer === 'off' && !out.nextLayer) out.noOuter = true
  if (excluded.length) out.exclude = excluded
  return out
}

// Conversational amendments replace just the mentioned category. A second
// occasion's old pins must not leak into the next one-occasion request.
export function reversePlan(q) {
  if (!q.second) return q
  return {
    ...q,
    first: q.second,
    second: q.first,
    pins: q.nextPins || [],
    nextPins: q.pins || [],
    layer: q.nextLayer || (q.layer === 'off' ? 'off' : 'auto'),
    nextLayer: q.layer || 'auto',
  }
}
// Remap constraints by occasion identity. Replacing a date drops rules
// for that date. Global restrictions and the surviving date are unchanged.
export function scheduleFor(q, first, second = '') {
  if (first === q.first && second === (q.second || '')) return q
  const side = (date) =>
    date && date === q.first
      ? { pins: q.pins || [], layer: q.layer || 'auto' }
      : date && date === q.second
        ? { pins: q.nextPins || [], layer: q.nextLayer || 'auto' }
        : { pins: [], layer: q.noOuter ? 'off' : 'auto' }
  const a = side(first),
    b = side(second)
  const next = {
    ...q,
    first,
    second,
    pins: a.pins,
    nextPins: b.pins,
    layer: a.layer,
    nextLayer: b.layer,
    repeat: false,
  }
  if (![a.layer, b.layer].includes('on')) next.blazerOnly = false
  for (const key of ['avoidByOccasion', 'excludeByOccasion']) {
    next[key] = Object.fromEntries(
      Object.entries(q[key] || {}).filter(([date]) => date === first || date === second),
    )
  }
  return next
}
export function amendPlan(current, parsed) {
  if (current.second && parsed.first === current.second && parsed.second === current.first)
    current = reversePlan(current)
  else if (parsed.first && current.first)
    current = scheduleFor(current, parsed.first, parsed.second || '')
  // Without an explicit date a replacement belongs to the only pinned
  // slot of its kind. A fresh two-date request has its own bindings.
  if (current.second && !parsed.first && parsed.pins?.length) {
    const categories = (ids) => new Set((ids || []).map((id) => byId[id].category))
    const a = categories(current.pins),
      b = categories(current.nextPins)
    const move = parsed.pins.filter((id) => b.has(byId[id].category) && !a.has(byId[id].category))
    if (move.length)
      parsed = {
        ...parsed,
        pins: parsed.pins.filter((id) => !move.includes(id)),
        nextPins: unique(parsed.nextPins || [], move),
      }
  }
  const next = { ...current, ...parsed }
  if (parsed.layer === 'on' || parsed.nextLayer === 'on') next.noOuter = false
  // Per-occasion prohibitions belong to calendar keys, even after date reversal.
  const scoped = {}
  for (const [date, pins] of [
    [next.first, parsed.pins],
    [next.second, parsed.nextPins],
  ]) {
    if (!date) continue
    const prior = (current.excludeByOccasion?.[date] || []).filter((id) => !pins?.includes(id))
    const exclusions = unique(prior, parsed.excludeByOccasion?.[date] || [])
    if (exclusions.length) scoped[date] = exclusions
  }
  next.excludeByOccasion = scoped
  next.avoidByOccasion = {}
  for (const date of [next.first, next.second].filter(Boolean)) {
    const avoided = unique(
      current.avoidByOccasion?.[date] || [],
      parsed.avoidByOccasion?.[date] || [],
    )
    if (avoided.length) next.avoidByOccasion[date] = avoided
  }
  if (parsed.avoid) next.avoid = unique(current.avoid || [], parsed.avoid)
  const added = unique(parsed.pins || [], parsed.nextPins || [])
  for (const [field, layer] of [
    ['pins', 'layer'],
    ['nextPins', 'nextLayer'],
  ]) {
    const explicit = parsed[field]?.find((id) => byId[id].category === 'outer')
    if (explicit && !/blazer/i.test(byId[explicit].en)) {
      next.blazerOnly = false
      next.noOuter = false
      next[layer] = 'on'
    }
  }
  next.exclude = unique(current.exclude || [], parsed.exclude || []).filter(
    (id) => !added.includes(id),
  )
  if (parsed.layer === 'off' && !parsed.nextLayer) {
    next.nextLayer = 'off'
    next.blazerOnly = false
  } else if (parsed.layer === 'on' && !parsed.nextLayer && next.nextLayer === 'off')
    next.nextLayer = 'auto'
  for (const [field, rule] of [
    ['pins', 'layer'],
    ['nextPins', 'nextLayer'],
  ]) {
    const update = parsed[field] || []
    const changed = new Set(update.map((id) => byId[id].category))
    next[field] = unique(
      (current[field] || []).filter((id) => !changed.has(byId[id].category)),
      update,
    ).filter(
      (id) =>
        !next.exclude.includes(id) &&
        (!scoped[field === 'pins' ? next.first : next.second]?.includes(id) || update.includes(id)) &&
        !(byId[id].category === 'outer' && next[rule] === 'off') &&
        !(next.onlyPants && byId[id].en.includes('skirt')),
    )
  }
  if (parsed.first && (parsed.first !== current.first || parsed.second !== current.second))
    next.repeat = false
  if (!next.second) {
    next.nextPins = []
    next.nextLayer = next.noOuter ? 'off' : 'auto'
    next.repeat = false
  }
  return next
}

// Edit the requested side in the original orientation. Never reverse the
// optimizer inputs or discard the other occasion's constraints during a swap.
export function editPlan(q, { side = 'a', swap = '', pick, pins, first }) {
  if (!swap && first && first !== q.first && first !== q.second) {
    q = scheduleFor(q, first, q.second)
    pins = q.pins || []
    pick = null
  }
  const secondSide = side === 'b' && !!swap && !!q.second
  const field = secondSide ? 'nextPins' : 'pins'
  const rule = secondSide ? 'nextLayer' : 'layer'
  const out = { ...q, [field]: pins }
  if (pick && byId[pick]?.category === 'outer' && !/blazer/i.test(byId[pick].en))
    out.blazerOnly = false
  if (swap === 'outer' && pick === 'remove') out[rule] = 'off'
  else if (pins.some((id) => byId[id]?.category === 'outer')) out[rule] = 'on'
  else if (!swap && q.pins?.some((id) => byId[id]?.category === 'outer') && !q.blazerOnly)
    out[rule] = 'auto'
  return out
}
