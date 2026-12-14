'use client'
import { useEffect, useRef, useState } from 'react'
import {
  Camera,
  ImagePlus,
  Trash2,
  Check,
  RefreshCcw,
  Plus,
  Shirt,
  ScanLine,
  X,
  LockKeyhole,
} from 'lucide-react'
import { localGarment, typeGarment, wardrobeTypes, colorNote, validPair } from '../lib/wardrobe.mjs'
import { labels, byId, occasions } from '../lib/catalog.mjs'
import { makeQueue, prefix, progressOf } from '../lib/layers.mjs'
import { money } from './ui'

const mistakes = {
  SAMPLE: [
    'The example did not load. Try again or choose an image.',
    'Chưa tải được đồ mẫu. Thử lại hoặc chọn ảnh khác.',
  ],
  FORMAT: [
    'Choose a JPEG, PNG or WebP photo up to 20 MB.',
    'Chọn ảnh JPEG, PNG hoặc WebP tối đa 20 MB.',
  ],
  SIZE: [
    'Use a photo at least 320 px wide and under 50 megapixels.',
    'Dùng ảnh rộng từ 320 px và dưới 50 megapixel.',
  ],
  COUNT: ['Choose at most two pieces, one per photo.', 'Chọn tối đa hai món, mỗi ảnh một món.'],
  DUP: [
    'That photo is already here. Choose another garment.',
    'Ảnh đã được chọn. Hãy chọn món khác.',
  ],
  CAMERA: [
    'Camera unavailable. Check permission or choose a photo from your library.',
    'Không mở được camera. Kiểm tra quyền hoặc chọn ảnh có sẵn.',
  ],
  SAME: ['Choose a different type from the store piece.', 'Chọn loại khác với món của cửa hàng.'],
}
function note(t, p, group) {
  const k = colorNote(p.hex, group[0].hex)
  const mine = group.map((x) => t(x.en, x.vi).toLocaleLowerCase()).join(t(' and ', ' và '))
  const piece = t(p.en, p.vi).toLocaleLowerCase()
  return {
    contrast: t(
      'The ' + piece + ' stands out against your ' + mine + '.',
      'Màu ' + piece + ' nổi bật trên nền ' + mine + ' của bạn.',
    ),
    tonal: t(
      'Your ' + mine + ' and the ' + piece + ' are close in tone. Mix textures for definition.',
      'Màu ' + mine + ' và ' + piece + ' khá gần nhau. Tạo điểm nhấn bằng chất liệu.',
    ),
    base: t(
      'A neutral shade balances the ' + piece + ' with your ' + mine + '.',
      'Tông trung tính giúp cân bằng ' + piece + ' với ' + mine + '.',
    ),
    accent: t(
      'The ' + piece + ' and your ' + mine + ' bring different hues. Keep other layers simple.',
      'Màu ' + piece + ' và ' + mine + ' tạo hai điểm nhấn. Giữ các lớp khác đơn giản.',
    ),
    unknown: t(
      'Compare the cut of the ' + piece + ' with your ' + mine + '.',
      'So phom của ' + piece + ' với ' + mine + ' trên ảnh.',
    ),
  }[k]
}
function DressRules({ pieces, checks, blocked, setBlocked, t }) {
  return (
    <details className="suitability">
      <summary>{t('Check the dress code', 'Kiểm tra yêu cầu trang phục')}</summary>
      <p>
        {t(
          'Check when you can’t wear each piece. Swapping occasions keeps these choices.',
          'Chọn dịp cần tránh cho từng món. Đổi lịch vẫn giữ lựa chọn của bạn.',
        )}
      </p>
      {pieces.map((item) => (
        <fieldset key={item.id} className="dressRules">
          <legend>
            {t('Avoid ', 'Tránh mặc ') + t(item.en, item.vi).toLowerCase() + t(' for', ' khi')}
          </legend>
          {checks
            .filter((x) => x.piece.id === item.id)
            .map((x) => (
              <label className="consent" key={x.key}>
                <input
                  type="checkbox"
                  checked={!!blocked[x.key]}
                  onChange={(e) => {
                    const checked = e.target.checked
                    setBlocked((old) => ({ ...old, [x.key]: checked }))
                  }}
                />
                {t(...occasions[x.occasion])}
              </label>
            ))}
        </fieldset>
      ))}
    </details>
  )
}
// A second outfit can use the identical first two rendered layers.
function WardrobeDay({ p, t, alternatives, items, cache, onPair, schedule }) {
  const { first, second, day, night, blocked, setBlocked, checks, conflicts, layer, base } = schedule
  const { coatFirst, wearFirst } = schedule
  if (!schedule.active)
    return (
      <section className="wardrobeDay soloDay">
        <label>
          {t('Occasion', 'Dịp mặc')}
          <select
            value={first}
            onChange={(e) => {
              const next = e.target.value
              if (next === second) night(first)
              day(next)
            }}
          >
            {p.occasions.map((oc) => (
              <option key={oc} value={oc}>
                {t(...occasions[oc])}
              </option>
            ))}
          </select>
        </label>
        <DressRules pieces={items} {...{ checks, blocked, setBlocked, t }} />
        {conflicts.length > 0 && (
          <p role="alert" className="warning">
            {t(
              'This pairing conflicts with your dress code for ',
              'Bộ này chưa hợp yêu cầu trang phục khi ',
            ) + t(...occasions[first]).toLowerCase()}
          </p>
        )}
      </section>
    )
  const queue = makeQueue([p, ...alternatives])
  const { remaining } = progressOf(queue, cache)
  return (
    <section
      className="wardrobeDay"
      aria-label={t('One change with your wardrobe', 'Đổi một món cùng tủ đồ')}
    >
      <div className="dayTitle">
        <strong>{t('Two looks, one purchase', 'Hai bộ, mua một món')}</strong>
        <span>{money(p.price)}</span>
      </div>
      <div className="dayColumns">
        {[first, second].map((key, i) => {
          const withCoat = coatFirst ? i === 0 : i === 1
          const pair = withCoat ? alternatives : base
          const current = items.length === pair.length && pair.every((x) => items.includes(x))
          const result = cache[prefix(queue, withCoat ? 3 : 2)]?.src
          return (
            <div key={i}>
              <select
                aria-label={
                  i ? t('Second occasion', 'Dịp thứ hai') : t('First occasion', 'Dịp đầu tiên')
                }
                value={key}
                onChange={(e) => {
                  const next = e.target.value
                  if (next === (i ? first : second)) (i ? day : night)(key)
                  ;(i ? night : day)(next)
                }}
              >
                {p.occasions.map((oc) => (
                  <option key={oc} value={oc}>
                    {t(...occasions[oc])}
                  </option>
                ))}
              </select>
              <button className="dayButton" aria-pressed={current} onClick={() => onPair(pair)}>
                {conflicts.some((x) => x.occasion === key) && (
                  <b className="dayConflict">{t('Check dress code', 'Kiểm tra trang phục')}</b>
                )}
                <span>
                  {result ? (
                    <img
                      className="dayResult"
                      src={result}
                      alt={t('AI preview · Clothsy', 'Ảnh AI · Clothsy')}
                    />
                  ) : (
                    [p, ...pair].map((x) => <img key={x.id} src={x.thumb} alt={t(x.en, x.vi)} />)
                  )}
                </span>
                <b>
                  {result
                    ? t('AI preview', 'Ảnh AI')
                    : withCoat
                      ? (coatFirst ? t('Wear ', 'Mặc ') : t('Add ', 'Thêm ')) +
                        t(layer.en, layer.vi).toLowerCase()
                      : coatFirst
                        ? t('Remove ', 'Cởi ') + t(layer.en, layer.vi).toLowerCase()
                        : t('Base look', 'Bộ đầu')}
                </b>
              </button>
            </div>
          )
        })}
      </div>
      <p>
        {t(
          'Choose your occasions. Only the shop item has dress code tags.',
          'Chọn hai dịp. Chỉ món của cửa hàng có gợi ý dịp mặc.',
        )}
      </p>
      <DressRules pieces={[base[0], layer]} {...{ checks, blocked, setBlocked, t }} />
      {conflicts.length > 0 && (
        <div className="warning" role="alert">
          <b>{t('Dress code conflict', 'Không hợp yêu cầu trang phục')}</b>
          {conflicts.map((x) => (
            <p key={x.key}>
              {t(x.piece.en, x.piece.vi)} · {t(...occasions[x.occasion])}
            </p>
          ))}
          <p>
            {t(
              'Replace the flagged piece or choose a different occasion.',
              'Hãy thay món đã đánh dấu hoặc chọn dịp khác.',
            )}
          </p>
          {conflicts.every((x) => x.piece.id === layer.id) &&
            !blocked[layer.fingerprint + '|' + (coatFirst ? second : first)] && (
              <button
                type="button"
                className="secondary wide"
                onClick={() => {
                  wearFirst(!coatFirst)
                }}
              >
                {t('Wear the layer for ', 'Mặc áo khoác cho dịp ') +
                  t(...occasions[coatFirst ? second : first]).toLowerCase()}
              </button>
            )}
        </div>
      )}
      <p>
        {remaining
          ? t(
              'Both previews share the first two steps. New credits needed',
              'Hai ảnh dùng chung hai bước đầu. Số lượt mới cần dùng',
            ) +
            ' · ' +
            remaining
          : t('Both previews are ready.', 'Đã có cả hai ảnh thử.')}
      </p>
    </section>
  )
}
export function OutfitBoard({
  p,
  items,
  t,
  cache,
  onTry,
  onProduct,
  mode,
  pending,
  alternatives,
  onPair,
  schedule,
}) {
  const [override, confirmOverride] = useState('')
  const { first, second, conflicts } = schedule
  const conflictsFor = (list) =>
    conflicts.filter(
      (c) =>
        list.includes(c.piece) &&
        (!schedule.active ||
          list.length === 2 ||
          c.occasion === ((list[0].category === 'outer') !== schedule.coatFirst ? second : first)),
    )
  const activeConflicts = conflictsFor(items)
  const scope = JSON.stringify([
    schedule.coatFirst,
    first,
    second,
    items.map((x) => x.id),
    activeConflicts.map((c) => c.key),
  ])
  const needsReview = activeConflicts.length > 0 && override !== scope
  useEffect(() => confirmOverride(''), [scope])
  const all = [p, ...items],
    steps = makeQueue(all)
  const groups = new Map()
  for (const item of items) {
    const code = colorNote(p.hex, item.hex)
    groups.set(code, [...(groups.get(code) || []), item])
  }
  const { completed, remaining } = progressOf(steps, cache)
  const recovering = remaining > 0 && pending.has(prefix(steps, completed.length + 1))
  const allowance = Math.min(mode.available, mode.sessionRemaining ?? Infinity)
  const lower =
    items.length === 2
      ? items
          .map((x) => [x])
          .filter((a) => validPair(p, a) && conflictsFor(a).length === 0)
          .map((a) => ({ a, n: progressOf(makeQueue([p, ...a]), cache).remaining }))
          .find((x) => x.n <= allowance)
      : null
  const image = cache[prefix(steps, steps.length)]?.src
  const wardrobeLayer = items.find((x) => x.category === 'outer')
  const keptLayer = items.find((x) => x.category !== 'outer')
  function costOption(list) {
    const alt = makeQueue([p, ...list])
    const { remaining: n, completed } = progressOf(alt, cache)
    if (n && pending.has(prefix(alt, completed.length + 1)))
      return <span>{t('Retrieve', 'Lấy lại ảnh')}</span>
    return (
      <span>
        {n === 0
          ? t('Ready', 'Đã có')
          : mode?.live && n > allowance
            ? t('Short by ', 'Thiếu ') + (n - allowance)
            : n + ' ' + t(n === 1 ? 'credit' : 'credits', 'lượt')}
      </span>
    )
  }
  return (
    <section className="outfitCheck">
      <div className="lookHeading">
        <small>{t('Your pairing', 'Bộ bạn vừa phối')}</small>
        <span>
          {items.some((x) => x.sample) ? (
            t('Sample wardrobe', 'Tủ đồ mẫu')
          ) : (
            <>
              {items.length} {t('owned · 1 to buy', 'đã có · mua 1')}
            </>
          )}
        </span>
      </div>
      <div className="pairTotals" role="status">
        <strong>{money(p.price)}</strong>
        <span>
          {!remaining
            ? t('Image ready', 'Đã có ảnh')
            : recovering
              ? t('Retrieve · no new credits', 'Lấy lại · 0 lượt mới')
              : !mode.live
                ? t('Free comparison', 'Phối miễn phí')
                : t('AI preview · ', 'Thử ảnh · ') +
                  remaining +
                  ' ' +
                  t(remaining === 1 ? 'credit' : 'credits', 'lượt')}
        </span>
      </div>
      {alternatives.length === 2 && alternatives.every((v) => validPair(p, [v])) && (
        <div
          className="pairChoices"
          role="group"
          aria-label={t('Compare combinations', 'So sánh cách phối')}
        >
          {alternatives.map((v, i) => (
            <button
              key={v.id}
              aria-pressed={items.length === 1 && items[0].id === v.id}
              onClick={() => onPair([v])}
            >
              {t(v.en, v.vi)}
              {alternatives[0].kind === alternatives[1].kind ? ' ' + (i + 1) : ''}
              {costOption([v])}
            </button>
          ))}
          {validPair(p, alternatives) && (
            <button aria-pressed={items.length === 2} onClick={() => onPair(alternatives)}>
              {t('Both', 'Cả hai')}
              {costOption(alternatives)}
            </button>
          )}
        </div>
      )}
      <div className={'flatCombo ' + (items.length === 2 ? 'trio' : '')}>
        {all.map((x) => (
          <figure key={x.id}>
            <img src={x.thumb} alt={t(x.en, x.vi)} />
            <figcaption>{x.personal ? t(x.en, x.vi) : t('Store item', 'Sản phẩm')}</figcaption>
          </figure>
        ))}
      </div>
      {image && (
        <div>
          <img
            className="closetResult"
            src={image}
            alt={t('AI-generated try-on', 'Ảnh thử tạo bằng AI')}
          />
          <p>{t('AI preview · Actual fit may vary.', 'Ảnh thử AI · Độ vừa thực tế có thể khác.')}</p>
        </div>
      )}
      {wardrobeLayer && keptLayer && colorNote(p.hex, keptLayer.hex) === 'contrast' ? (
        <div className="colorNotes">
          <span>
            {all.map((x) => (
              <i key={x.id} style={{ background: x.hex || '#eee' }} />
            ))}
          </span>
          <p>
            {t(
              'Wear the ' +
                wardrobeLayer.en.toLowerCase() +
                ' open. Without it, the contrast between the ' +
                p.en.toLowerCase() +
                ' and your ' +
                keptLayer.en.toLowerCase() +
                ' still defines the look.',
              'Mặc mở ' +
                wardrobeLayer.vi.toLowerCase() +
                '. Khi bỏ lớp khoác, ' +
                p.vi.toLowerCase() +
                ' và ' +
                keptLayer.vi.toLowerCase() +
                ' vẫn tạo tương phản sáng tối.',
            )}
          </p>
        </div>
      ) : (
        [...groups.values()].map((group) => (
          <div className="colorNotes" key={group[0].id}>
            <span>
              <i style={{ background: p.hex }} />
              {group.map((x) => (
                <i key={x.id} style={{ background: x.hex || '#eee' }} />
              ))}
            </span>
            <p>{note(t, p, group)}</p>
          </div>
        ))
      )}
      <WardrobeDay {...{ p, t, alternatives, items, cache, onPair, schedule }} />
      <div className="onlyCost">
        <span>
          {t('New purchase', 'Món cần mua')}
          <b>{t(p.en, p.vi)}</b>
        </span>
        <strong>{money(p.price)}</strong>
      </div>
      {!recovering && remaining > 0 && (
        <div className="creditQuote">
          <b>{t('AI preview', 'Thử bằng AI')}</b>
          <span>
            {steps.length - remaining > 0
              ? steps.length - remaining + t(' reused · ', ' lớp có sẵn · ')
              : ''}
            {remaining} {t(remaining === 1 ? 'new layer' : 'new layers', 'lớp mới')} × 1{' '}
            {t('credit', 'lượt')}
          </span>
        </div>
      )}
      {!recovering && remaining > 0 && mode?.live && allowance < remaining && (
        <p className="capNote">
          {mode.sessionRemaining < remaining
            ? t(
                'Your session has ' +
                  mode.sessionRemaining +
                  ' steps left. You can still compare without a render.',
                'Phiên của bạn còn ' +
                  mode.sessionRemaining +
                  ' lượt. Bạn vẫn có thể so sánh miễn phí.',
              )
            : t(
                'Only ' +
                  mode.available +
                  ' public credits left. ' +
                  (lower
                    ? 'Choose the available pair below or enter a judge code.'
                    : 'You can still compare here for free.'),
                'Còn ' +
                  mode.available +
                  ' lượt công khai. ' +
                  (lower
                    ? 'Chọn cặp đủ lượt bên dưới hoặc nhập mã giám khảo.'
                    : 'Bạn vẫn có thể xem phối đồ miễn phí.'),
              )}
        </p>
      )}
      {!recovering && mode.live && allowance < remaining && lower && (
        <section className="wardrobeOffer">
          <span>
            {t('Within your allowance', 'Vừa số lượt còn lại')} · {t(p.en, p.vi)} +{' '}
            {t(lower.a[0].en, lower.a[0].vi)}
          </span>
          <button className="secondary wide" onClick={() => onPair(lower.a)}>
            {t('Choose this pair', 'Chọn cặp này')} · {lower.n}{' '}
            {t(lower.n === 1 ? 'credit' : 'credits', 'lượt')}
          </button>
        </section>
      )}
      {remaining > 1 && mode.live && allowance === 1 && !recovering && (
        <button className="secondary wide tryShopOnly" onClick={() => onTry([])}>
          {t('Try the store piece only · 1 credit', 'Chỉ thử món cửa hàng · 1 lượt')}
        </button>
      )}
      {activeConflicts.length > 0 && (
        <label className="consent dressOverride">
          <input
            type="checkbox"
            checked={override === scope}
            onChange={(e) => confirmOverride(e.target.checked ? scope : '')}
          />
          <span>
            {t(
              'Use this pairing despite the dress code conflict',
              'Vẫn dùng cách phối này dù chưa hợp yêu cầu trang phục',
            )}{' '}
            ·{' '}
            {activeConflicts
              .map((c) => t(c.piece.en, c.piece.vi) + ' (' + t(...occasions[c.occasion]) + ')')
              .join(', ')}
          </span>
        </label>
      )}
      <button
        className="primary wide"
        disabled={needsReview && !recovering && !image}
        onClick={() => onTry(items, needsReview)}
      >
        <Camera />
        {recovering
          ? t('Retrieve result · 0 new credits', 'Lấy lại kết quả · 0 lượt mới')
          : image
            ? t('View result', 'Xem kết quả')
            : mode.live && allowance < remaining
              ? t('Review limits', 'Xem hạn mức')
              : t('Try selected outfit', 'Thử bộ đã chọn')}
        {!image &&
          !recovering &&
          ' · ' + remaining + ' ' + t(remaining === 1 ? 'credit' : 'credits', 'lượt')}
      </button>
      <button className="link wide" disabled={needsReview} onClick={onProduct}>
        {t('Choose size & add to bag', 'Chọn cỡ và thêm vào giỏ')}
      </button>
    </section>
  )
}
function focusWardrobe(node) {
  if (node && document.activeElement === document.body) node.focus({ preventScroll: true })
}

export function Wardrobe({
  p,
  t,
  owned,
  save,
  remove,
  onTry,
  cache,
  onProduct,
  mode,
  pending,
  covered,
  dress: blocked,
  setDress: setBlocked,
  sampleEntry,
}) {
  const [coatFirst, wearFirst] = useState(false)
  const [first, day] = useState(p.occasions[0])
  const [second, night] = useState(p.occasions[1])
  const launched = useRef(false),
    userPicked = useRef(false)
  const [picture, snapshot] = useState(false),
    [ready, setReady] = useState(false),
    [processing, prepare] = useState(false),
    [error, fail] = useState(''),
    [which, choose] = useState([])
  const media = useRef(null),
    video = useRef(null),
    upload = useRef(null),
    focus = useRef(null),
    generation = useRef(0),
    alive = useRef(true)
  const remaining = 2 - owned.length
  const parts = owned.map((x) => (x.kind ? typeGarment(x, x.kind) : x))
  const combo = parts.filter((x) => which.includes(x.fingerprint))
  const valid = validPair(p, combo)
  const layer = parts.find((x) => x.category === 'outer')
  const base = parts.filter((x) => x !== layer)
  const active = !!(
    second &&
    layer &&
    parts.length === 2 &&
    validPair(p, parts) &&
    p.category !== 'outer'
  )
  const checks = (active ? [...base, layer] : combo).flatMap((piece) =>
    p.occasions.map((occasion) => ({ piece, occasion, key: piece.fingerprint + '|' + occasion })),
  )
  const conflicts = checks.filter(
    (x) =>
      blocked[x.key] &&
      (!active
        ? x.occasion === first
        : x.piece === layer
          ? x.occasion === (coatFirst ? first : second)
          : [first, second].includes(x.occasion)),
  )
  const schedule = {
    coatFirst,
    wearFirst,
    first,
    second,
    day,
    night,
    blocked,
    setBlocked,
    checks,
    conflicts,
    layer,
    base,
    active,
  }
  function stop() {
    generation.current++
    media.current?.getTracks().forEach((x) => x.stop())
    media.current = null
    if (video.current) video.current.srcObject = null
  }
  function cancel() {
    stop()
    snapshot(false)
    setReady(false)
  }
  useEffect(() => {
    alive.current = true
    const onHide = () => {
      if (document.hidden) cancel()
    }
    const esc = (e) => {
      if (e.key === 'Escape') cancel()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', cancel)
    window.addEventListener('keydown', esc)
    return () => {
      alive.current = false
      stop()
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', cancel)
      window.removeEventListener('keydown', esc)
    }
  }, [])
  // Never keep a live camera (or pending permission request) behind another surface.
  useEffect(() => {
    if (covered && picture) cancel()
  }, [covered, picture])
  const samples = [
    ['b3', 'jeans'],
    ['t3', 'tee'],
    ['o2', 'cardigan'],
  ].filter(([id]) => byId[id].category !== p.category)
  useEffect(() => {
    if (!sampleEntry || launched.current) return
    launched.current = true
    if (!owned.length) demo()
    else if (owned.every((x) => x.sample) && validPair(p, parts)) pair(entrySet(parts), true)
  }, [sampleEntry])
  useEffect(() => {
    if (
      !sampleEntry ||
      mode.loading ||
      userPicked.current ||
      owned.length !== 2 ||
      !owned.every((x) => x.sample)
    )
      return
    const wanted = entrySet(parts).map((x) => x.fingerprint)
    if (wanted.join() !== which.join()) choose(wanted)
  }, [sampleEntry, mode.loading, mode.live, mode.available, mode.sessionRemaining, owned])
  function entrySet(list) {
    // Let the free board show both schedules, with an affordable preview selected.
    return sampleEntry && mode.live && Math.min(mode.available, mode.sessionRemaining ?? 6) === 2
      ? list.filter((x) => x.category !== 'outer')
      : list
  }
  async function demo() {
    if (processing || owned.length) return
    prepare(true)
    fail('')
    try {
      const example = await Promise.all(
        samples.map(async ([id, kind]) => {
          const r = await fetch(byId[id].image)
          if (!r.ok) throw Error('SAMPLE')
          const data = await localGarment(await r.blob())
          return typeGarment({ ...data, sample: true }, kind)
        }),
      )
      if (!alive.current) return
      const list = example.map((x) => ({ ...x, thumb: URL.createObjectURL(x.file) }))
      save(list)
      pair(entrySet(list), true)
    } catch {
      if (alive.current) fail('SAMPLE')
    } finally {
      if (alive.current) prepare(false)
    }
  }
  async function camera() {
    if (!remaining || processing || picture) return
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('CAMERA')
      return
    }
    fail('')
    setReady(false)
    snapshot(true)
    const n = ++generation.current
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 1600 },
        },
      })
      if (!alive.current || n !== generation.current || document.hidden) {
        stream.getTracks().forEach((x) => x.stop())
        return
      }
      media.current = stream
      if (!video.current) await new Promise((r) => requestAnimationFrame(r))
      if (n !== generation.current || !video.current) {
        stream.getTracks().forEach((x) => x.stop())
        return
      }
      video.current.srcObject = stream
      await video.current.play()
      if (alive.current && n === generation.current) {
        setReady(true)
        video.current.closest('.finder')?.scrollIntoView({ block: 'center' })
      }
    } catch {
      if (alive.current && n === generation.current) {
        cancel()
        fail('CAMERA')
      }
    }
  }
  async function importFiles(files) {
    if (!files.length || processing) return
    if (files.length > remaining) {
      fail('COUNT')
      return
    }
    prepare(true)
    fail('')
    try {
      const incoming = await Promise.all(files.map(localGarment))
      if (!alive.current) return
      if (
        new Set([...owned, ...incoming].map((x) => x.fingerprint)).size !==
        owned.length + incoming.length
      )
        throw Error('DUP')
      save([
        ...owned,
        ...incoming.map((x) => ({ ...x, kind: '', thumb: URL.createObjectURL(x.file) })),
      ])
      choose([])
    } catch (e) {
      if (alive.current) fail(mistakes[e.message] ? e.message : 'FORMAT')
    } finally {
      if (alive.current) prepare(false)
    }
  }
  async function capture() {
    if (!ready || !video.current) return
    const v = video.current,
      c = document.createElement('canvas')
    if (!v.videoWidth || !v.videoHeight) return
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d').drawImage(v, 0, 0)
    cancel()
    const f = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.94))
    if (alive.current) await importFiles([f])
  }
  function pair(list, automatic = false) {
    if (!automatic) userPicked.current = true
    if (!validPair(p, list)) {
      fail('SAME')
      return
    }
    fail('')
    choose(list.map((x) => x.fingerprint))
    requestAnimationFrame(() => {
      focus.current?.focus({ preventScroll: true })
      focus.current?.scrollIntoView({
        block: 'start',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    })
  }
  function drop(x) {
    remove([x.fingerprint])
    fail('')
    choose([])
  }
  return (
    <div className="closet">
      <div className="closetHeader">
        <div>
          <h1 ref={focusWardrobe} id="product-title" tabIndex={-1}>
            {t('Pair with my clothes', 'Phối với đồ của mình')}
          </h1>
          <p>
            {t(
              'Add one or two pieces. Photograph each one separately.',
              'Chụp riêng từng món. Chỉ cần một hoặc hai ảnh.',
            )}
          </p>
        </div>
        <button className="anchorItem" onClick={onProduct}>
          <img src={p.thumb} alt={t(p.en, p.vi)} />
          <span>
            <small>{p.brand}</small>
            <b>{t(p.en, p.vi)}</b>
            <span>{money(p.price)}</span>
          </span>
        </button>
      </div>
      <div className={'closetMain ' + (valid ? 'hasPreview' : '')}>
        <div>
          {picture ? (
            <div className="finder">
              <div className="liveFrame">
                <video
                  ref={video}
                  playsInline
                  autoPlay
                  muted
                  aria-label={t('Garment camera', 'Camera chụp quần áo')}
                />
                <i />
                {!ready && (
                  <p role="status">{t('Waiting for camera permission…', 'Chờ cấp quyền camera…')}</p>
                )}
              </div>
              <div>
                <button className="ico" onClick={cancel} aria-label={t('Close camera', 'Tắt camera')}>
                  <X />
                </button>
                <button
                  className="shutter"
                  disabled={!ready}
                  onClick={capture}
                  aria-label={t('Capture photo', 'Chụp ảnh')}
                />
                <button
                  className="ico"
                  onClick={() => {
                    cancel()
                    upload.current.click()
                  }}
                  aria-label={t('Use library', 'Từ thư viện')}
                >
                  <ImagePlus />
                </button>
              </div>
              <p>
                {t(
                  'Place the whole garment in frame on a light background. No people.',
                  'Đặt trọn một món trên nền sáng. Không chụp người.',
                )}
              </p>
            </div>
          ) : (
            <>
              {owned.some((x) => x.sample) && (
                <button
                  className="link wide"
                  onClick={() => {
                    remove(owned.filter((x) => x.sample).map((x) => x.fingerprint))
                    choose([])
                  }}
                >
                  {t('Clear sample clothes', 'Bỏ đồ mẫu')}
                </button>
              )}
              {!!owned.length && (
                <div className={'ownedCards ' + (owned.length === 1 ? 'justOne' : '')}>
                  {parts.map((x, i) => {
                    const wrong = x.category === p.category
                    return (
                      <article
                        key={x.fingerprint}
                        className={which.includes(x.fingerprint) ? 'paired' : ''}
                      >
                        <div className="ownImage">
                          <img
                            src={x.thumb}
                            alt={x.kind ? t(x.en, x.vi) : t('Your garment', 'Đồ của bạn')}
                          />
                          <button
                            className="ico"
                            aria-label={t('Remove photo ', 'Xóa ảnh ') + (i + 1)}
                            onClick={() => drop(x)}
                          >
                            <Trash2 />
                          </button>
                        </div>
                        <div className="slotCopy">
                          <label>
                            {t('Piece ', 'Món ')}
                            {i + 1}
                            <select
                              value={x.kind}
                              onChange={(e) => {
                                save(
                                  owned.map((a) =>
                                    a.fingerprint === x.fingerprint
                                      ? { ...a, kind: e.target.value }
                                      : a,
                                  ),
                                )
                                choose([])
                                fail('')
                              }}
                            >
                              <option value="">{t('Choose type', 'Chọn loại')}</option>
                              {['top', 'bottom', 'outer']
                                .filter((k) => k !== p.category)
                                .map((cat) => (
                                  <optgroup label={t(...labels[cat])} key={cat}>
                                    {Object.entries(wardrobeTypes)
                                      .filter(([, z]) => z.category === cat)
                                      .map(([kind, z]) => (
                                        <option key={kind} value={kind}>
                                          {t(z.en, z.vi)}
                                        </option>
                                      ))}
                                  </optgroup>
                                ))}
                            </select>
                          </label>
                          {wrong && (
                            <p className="warning">
                              {t('Same category. Try another item.', 'Trùng loại. Hãy thử món khác.')}
                            </p>
                          )}
                          <button
                            className="primary wide"
                            disabled={!x.kind || wrong}
                            aria-pressed={which.length === 1 && which.includes(x.fingerprint)}
                            onClick={() => pair([x])}
                          >
                            {x.kind && !wrong
                              ? t(
                                  'Pair with ' + x.en.toLowerCase(),
                                  'Phối với ' + x.vi.toLowerCase(),
                                ) +
                                (parts.length === 2 && parts[0].kind === parts[1].kind
                                  ? ' ' + (i + 1)
                                  : '')
                              : t('Pair', 'Kết hợp')}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
              {owned.length === 2 && parts.every((x) => x.kind) && (
                <div className="bothOption">
                  {validPair(p, parts) ? (
                    <button className="secondary wide" onClick={() => pair(parts)}>
                      <Plus />
                      {t('Use both pieces', 'Kết hợp cả hai món')}
                    </button>
                  ) : (
                    <p>
                      {t(
                        'These pieces fill the same slot. Pair each separately to compare.',
                        'Hai món trùng loại. Kết hợp riêng từng món để so sánh.',
                      )}
                    </p>
                  )}
                </div>
              )}
              {remaining > 0 && (
                <div className={owned.length ? 'moreCapture' : 'capturePanel'}>
                  {!owned.length && (
                    <div className="cameraExample" aria-hidden="true">
                      <span />
                      <Shirt />
                      <i />
                    </div>
                  )}
                  <div className="captureControls">
                    {!owned.length && (
                      <>
                        <h2>{t('What do you already own?', 'Bạn đang có món gì?')}</h2>
                        <p>
                          {p.category === 'top'
                            ? t(
                                'Try trousers, a skirt or a jacket.',
                                'Thử quần, chân váy hoặc áo khoác.',
                              )
                            : p.category === 'bottom'
                              ? t(
                                  'Try a shirt, knit or jacket.',
                                  'Thử áo sơ mi, áo len hoặc áo khoác.',
                                )
                              : t(
                                  'Try a favorite top or trousers.',
                                  'Thử với áo hoặc quần bạn thích.',
                                )}
                        </p>
                      </>
                    )}
                    <div className="photoBtns">
                      <button
                        className={owned.length ? 'secondary' : 'primary'}
                        onClick={camera}
                        disabled={processing}
                      >
                        <Camera />
                        {owned.length
                          ? t('Take another', 'Chụp thêm')
                          : t('Open camera', 'Mở camera')}
                      </button>
                      <button
                        className="secondary"
                        onClick={() => upload.current.click()}
                        disabled={processing}
                      >
                        <ImagePlus />
                        {t('Upload photo', 'Chọn ảnh')}
                      </button>
                    </div>
                    {!owned.length && (
                      <button className="demoWardrobe" disabled={processing} onClick={demo}>
                        <span>
                          {samples.map(([id]) => (
                            <img key={id} src={byId[id].thumb} alt="" />
                          ))}
                        </span>
                        <b>{t('Try a sample wardrobe', 'Dùng thử tủ đồ mẫu')}</b>
                      </button>
                    )}
                    {!owned.length && (
                      <p className="muted">
                        {t(
                          'One garment on a light background. No people.',
                          'Một món trên nền sáng. Không có người trong ảnh.',
                        )}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          <input
            type="file"
            ref={upload}
            hidden
            disabled={!remaining || processing}
            multiple={remaining > 1}
            aria-label={t('Upload garments', 'Tải ảnh quần áo')}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files)
              e.target.value = ''
              importFiles(files)
            }}
          />
          {error && (
            <p role="alert" className="warning">
              {t(...mistakes[error])}
            </p>
          )}
          {error === 'CAMERA' && (
            <label className="upload">
              <Camera />
              {t('Use phone camera', 'Dùng camera của điện thoại')}
              <input
                aria-label={t('Take photo on phone', 'Chụp bằng điện thoại')}
                type="file"
                capture="environment"
                accept="image/*"
                onChange={(e) => {
                  const files = Array.from(e.target.files)
                  e.target.value = ''
                  importFiles(files)
                }}
              />
            </label>
          )}
          <div className="localNote" role="status">
            <LockKeyhole />
            <span>
              {processing
                ? t('Preparing your photo…', 'Đang xử lý ảnh…')
                : t(
                    'Free to pair. Photos stay in this tab until you confirm a try-on.',
                    'Phối miễn phí. Ảnh chỉ ở thẻ này đến khi bạn xác nhận thử trên người.',
                  )}
            </span>
            <b>{owned.length}/2</b>
          </div>
        </div>
        {valid && (
          <div ref={focus} tabIndex={-1} className="previewHolder">
            <OutfitBoard
              items={combo}
              schedule={schedule}
              alternatives={parts}
              onPair={pair}
              {...{ p, t, cache, onTry, onProduct, mode, pending }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
