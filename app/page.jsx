'use client'
import Storefront, { useShopBag } from './storefront'
import { snapshotPlan, savedKey } from '../lib/saved-plan.mjs'
import { Without, Strategy } from './options'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Sparkles,
  Heart,
  SlidersHorizontal,
  ArrowLeftRight,
  Ruler,
  Plus,
  Check,
  Camera,
  GalleryHorizontalEnd,
  Bookmark,
  ListChecks,
  RefreshCcw,
  Trash2,
  ExternalLink,
} from 'lucide-react'
import { byId, labels, occasions, featured, fabric } from '../lib/catalog.mjs'
import { plan, advise, outsideChart, cost, total, unique, layers } from '../lib/engine.mjs'
import {
  Sheet,
  Look,
  Catalog,
  Planner,
  Profile,
  ProductImg,
  showIds,
  keyFor,
  ocIcon,
  money,
} from './ui'
import { EraseNotice } from './try-feedback'
import { Brand, Try } from './deferred'
import { ReceiptRecovery } from './receipts'
import { forgetReceipts } from '../lib/receipts.mjs'
import { post } from '../lib/try.mjs'
import { makeQueue, progressOf, prefix } from '../lib/layers.mjs'
function read(k, d) {
  try {
    const value = JSON.parse(localStorage.getItem('nep:' + k))
    if (value == null || typeof value !== typeof d || Array.isArray(value) !== Array.isArray(d))
      return d
    return value
  } catch {
    return d
  }
}
function store(k, v) {
  try {
    localStorage.setItem('nep:' + k, JSON.stringify(v))
  } catch {}
}
function tint(p, t) {
  return t(
    p.color,
    {
      Merlot: 'đỏ vang',
      Sky: 'xanh da trời',
      Bone: 'trắng ngà',
      Black: 'đen',
      Sage: 'xanh xám',
      Poppy: 'đỏ tươi',
      Ivory: 'kem',
      Navy: 'xanh than',
      Denim: 'xanh denim',
      Copper: 'nâu đồng',
      Olive: 'ô liu',
      Espresso: 'nâu đậm',
      Cream: 'kem',
      Sand: 'be',
      Indigo: 'chàm',
    }[p.color],
  )
}
function why(p, ids, oc, t) {
  if (p.category === 'outer')
    return t('Worn open, it keeps the neckline visible.', 'Mặc mở để lộ cổ áo trong.')
  if (p.id === 'b1')
    return t('The high waist balances a tucked top.', 'Cạp cao cân đối với áo sơ vin.')
  let other = byId[ids[p.category === 'top' ? 0 : 1]],
    shade = tint(p, t)
  if (p.id === 't1' && other.id === 'b1')
    return t('The fine rib contrasts with airy pleats.', 'Gân dệt nhỏ tương phản với ly quần rộng.')
  if (p.tags.includes('neutral'))
    return t(
      shade + ' anchors the ' + tint(other, t).toLowerCase() + ' tones.',
      'Màu ' + shade + ' làm nền cho sắc ' + tint(other, t) + '.',
    )
  return t(
    shade + ' brings a focal point to this ' + occasions[oc][0].toLowerCase() + ' look.',
    'Sắc ' + shade + ' tạo điểm nhấn cho dịp ' + occasions[oc][1].toLowerCase() + '.',
  )
}
export default function Home() {
  const shopBag = useShopBag()
  const [deletion, setDeletion] = useState('')
  const [route, setRoute] = useState('shop')
  const inStudio = route === 'studio'
  useEffect(() => {
    function changed() {
      const loc = location.hash.slice(1)
      setRoute(loc === 'studio' || /^(product|wardrobe)\/[tbo][1-6]$/.test(loc) ? loc : 'shop')
      M('')
      sw('')
      W('')
      D({})
    }
    changed()
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  function go(next) {
    if (next === route) {
      window.scrollTo(0, 0)
      return
    }
    location.hash = next
    if (next === 'studio') window.scrollTo(0, 0)
  }
  function studioProduct(p) {
    const start = p.occasions[0]
    const f = { first: start, second: '', pins: [p.id], body, owned }
    const option = plan(f).options[0]
    if (option) apply(f, option)
    else {
      D(f)
      M('plan')
    }
  }
  const [vi, V] = useState(false),
    t = (a, b) => (vi ? b : a)
  const [modal, M] = useState(''),
    [look, L] = useState(featured),
    [side, S] = useState('a'),
    [filters, F] = useState({}),
    [swap, sw] = useState(''),
    [draft, D] = useState({})
  const [selected, sel] = useState({}),
    [body, B] = useState({}),
    [owned, O] = useState([]),
    [saved, save] = useState([]),
    [plans, setPlans] = useState([]),
    [prev, P] = useState(null),
    [which, W] = useState('')
  const [addons, setAddons] = useState([])
  const [photo, setPhoto] = useState(null),
    [code, J] = useState(''),
    [mode, setMode] = useState({ live: false, available: 0, loading: true }),
    [busy, setBusy] = useState(false)
  const [, tick] = useState(0),
    refresh = () => tick((x) => x + 1),
    cache = useRef({}),
    pending = useRef(new Map())
  const load = () =>
    fetch('/api/mode', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw Error('OFFLINE')
        return r.json()
      })
      .then(setMode)
      .catch(() => setMode({ live: false, available: 0 }))
  useEffect(() => {
    // Keep the first visit in English and restore an explicit language choice.
    V(read('vi', false))
    // Old catalogue entries and stale browser storage should never break a new visit.
    const profile = read('profile', {})
    B(
      Object.fromEntries(
        Object.entries(profile).filter(([field, value]) =>
          field === 'fit'
            ? ['slim', 'regular', 'relaxed'].includes(value)
            : ['chest', 'waist', 'hips'].includes(field) &&
              ['number', 'string'].includes(typeof value) &&
              Number(value) >= 30 &&
              Number(value) <= 240,
        ),
      ),
    )
    save(
      read('saved', [])
        .filter(
          (look) =>
            Array.isArray(look?.a) &&
            [2, 3].includes(look.a.length) &&
            look.a.every(
              (id, i) =>
                typeof id === 'string' && byId[id]?.category === ['bottom', 'top', 'outer'][i],
            ) &&
            typeof look.first === 'string' &&
            Object.hasOwn(occasions, look.first),
        )
        .slice(0, 18)
        .map(({ a, first }) => ({ a, first, b: [], second: '' })),
    )
    setPlans(
      read('plans', [])
        .map((x) => snapshotPlan(x, x?.filters, x?.side))
        .filter(Boolean)
        .slice(0, 12),
    )
    const storedOwned = read('owned', []).filter((id) => typeof id === 'string' && !!byId[id]?.id)
    O(storedOwned)
    sel(
      Object.fromEntries(
        Object.entries(read('selected', {})).filter(([id, size]) =>
          byId[id]?.chart?.some(
            (row) => row.label === size && (row.units !== 0 || storedOwned.includes(id)),
          ),
        ),
      ),
    )
    load()
  }, [])
  useEffect(() => {
    document.documentElement.lang = vi ? 'vi' : 'en'
  }, [vi])
  const ids = look[side],
    oc = side === 'a' ? look.first : look.second,
    both = !!look.b.length,
    all = unique(look.a, look.b),
    purchase = all.filter((id) => !owned.includes(id))
  const q = { ...filters, first: look.first, second: look.second, owned, body }
  const name = (id) => t(byId[id].en, byId[id].vi)
  const toggleOwned = (id) => {
    let s = owned.includes(id) ? owned.filter((k) => k !== id) : [...owned, id]
    if (
      !s.includes(id) &&
      selected[id] &&
      byId[id].chart.some((r) => r.label === selected[id] && !r.units)
    ) {
      const next = { ...selected }
      delete next[id]
      sel(next)
      store('selected', next)
    }
    O(s)
    store('owned', s)
  }
  const size = (id) => selected[id] || advise(byId[id], body, owned.includes(id)).row?.label || ''
  const setSize = (id, value) => {
    let s = { ...selected, [id]: value }
    sel(s)
    store('selected', s)
  }
  const update = (obj) => {
    B(obj)
    store('profile', obj)
    sel({})
    store('selected', {})
  }
  const close = () => {
    if (!busy) {
      M('')
      sw('')
      D({})
      W('')
    }
  }
  function apply(f, o) {
    if (!o) return
    if (!inStudio) go('studio')
    if (f.body && f.body !== body && JSON.stringify(f.body) !== JSON.stringify(body)) update(f.body)
    P({ ...look, side, filters })
    L(o)
    const { body: discard, owned: ignored, ...keep } = f
    F(keep)
    S('a')
    close()
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    })
  }
  function choose(k) {
    D({
      body,
      owned,
      first: k,
      second: '',
      repeat: false,
      pins: [],
      nextPins: [],
      layer: 'auto',
      nextLayer: 'auto',
    })
    M('plan')
  }
  function undo() {
    if (!prev) return
    F(prev.filters)
    L(prev)
    S(prev.side)
    P(null)
    close()
  }
  const result = (arr) => {
    const keys = [...arr, ...addons.map((a) => a.id)]
    for (let n = keys.length; n >= arr.length; n--) {
      const row = cache.current[keyFor(keys.slice(0, n))]
      if (row) return row.src
    }
  }
  const snapshot = both ? snapshotPlan(look, q, side) : null
  function savePlans(next) {
    const list = next.slice(0, 12)
    setPlans(list)
    store('plans', list)
  }
  const fav = saved.some((x) => keyFor(x.a) === keyFor(ids))
  const like = () => {
    let next = fav
      ? saved.filter((x) => keyFor(x.a) !== keyFor(ids))
      : [{ a: ids, b: [], first: oc, second: '' }, ...saved].slice(0, 18)
    save(next)
    store('saved', next)
  }
  function erase() {
    forgetReceipts()
    for (let r of Object.values(cache.current)) URL.revokeObjectURL(r.src)
    if (photo) URL.revokeObjectURL(photo.src)
    cache.current = {}
    addons.forEach((a) => URL.revokeObjectURL(a.thumb))
    setAddons([])
    setPhoto(null)
    pending.current.clear()
    J('')
    unlink()
  }
  async function unlink() {
    setDeletion('pending')
    try {
      const response = await post('erase', null, {}, AbortSignal.timeout(12000))
      if (!response.ok || !(await response.json()).erased) throw Error('unlink')
      await load()
      setDeletion('done')
    } catch {
      setDeletion('error')
    }
  }
  useEffect(() => {
    if (deletion !== 'done') return
    const timeout = setTimeout(() => setDeletion(''), 7000)
    return () => clearTimeout(timeout)
  }, [deletion])
  const [first, second] = [look.first, look.second].map((k) => (k ? t(...occasions[k]) : ''))
  const changed = look.b.filter((k) => !look.a.includes(k)),
    removed = look.a.filter((k) => !look.b.includes(k))
  const list = useMemo(
    () => plan({ ...filters, first: look.first, second: look.second, owned, body }),
    [filters, look.first, look.second, owned, body],
  )
  const alternatives = list.options.filter(
    (o) => keyFor(o.a) !== keyFor(look.a) || keyFor(o.b) !== keyFor(look.b),
  )
  const alt = alternatives[0]
  const pairText =
    both && q.repeat
      ? t(
          'One outfit covers both occasions. Nothing extra to pack.',
          'Một bộ hợp cả hai dịp. Không cần mang thêm đồ.',
        )
      : both
        ? (changed.length === 0
            ? t('Take off the ', 'Cởi ') + name(removed[0]).toLowerCase()
            : removed.length === 0
              ? t('Add the ', 'Khoác thêm ') + name(changed[0]).toLowerCase()
              : t('Pack the ', 'Mang theo ') + name(changed[0]).toLowerCase()) +
          t(' for ', ' cho ') +
          second.toLowerCase() +
          '.'
        : t(
            'Add a second occasion to see what to pack.',
            'Thêm dịp thứ hai để biết cần mang theo gì.',
          )
  const moneyTotal = total(look, owned)
  const extra = moneyTotal - cost(look.a, owned)
  const headings = {
    plan: t('Plan your day', 'Lịch của bạn'),
    catalog: swap
      ? t('Swap a piece', 'Đổi món')
      : t('Pin pieces for Studio', 'Ghim món để phối đồ'),
    chat: t('Ask Nếp', 'Hỏi Nếp'),
    profile: t('My fit', 'Số đo của tôi'),
    bag: t('Shopping list', 'Danh sách mua'),
    compare: t('Compare looks', 'So sánh'),
    brand: t('For labels', 'Cho thương hiệu'),
    try: t('Try on me', 'Thử trên ảnh'),
    saved: t('Saved looks', 'Bộ đã lưu'),
    item: which ? name(which) : '',
  }
  const [affordable, selectAffordable] = useState(null)
  const queue = makeQueue(
    ids.map((id) => byId[id]),
    addons,
  )
  const progress = progressOf(queue, cache.current)
  const room = mode.live ? Math.min(mode.available, mode.sessionRemaining ?? 6) : 0
  const partial = progress.completed.length + room
  const canPreview =
    room > 0 &&
    room < progress.remaining &&
    !pending.current.has(prefix(queue, progress.completed.length + 1))
  function tryOn(count) {
    selectAffordable(typeof count === 'number' ? count : null)
    if (conflict || budgetIssue) {
      M(conflict ? 'profile' : 'plan')
      return
    }
    load()
    M('try')
  }
  function catalogFor(c) {
    sw(c)
    M('catalog')
  }
  const conflict = all.find((id) => advise(byId[id], body, owned.includes(id)).state === 'conflict')
  const budgetIssue = q.budget != null && q.budget !== '' && moneyTotal > q.budget
  const missingSize = purchase.find(
    (id) => !byId[id].chart.some((row) => row.label === size(id) && row.units > 0),
  )
  const mismatches = purchase.filter((id) => outsideChart(byId[id], body, size(id)).length > 0)
  const needsApproval = mismatches.length > 0 || budgetIssue
  const [override, confirmOverride] = useState('')
  const guardKey = JSON.stringify([
    moneyTotal,
    q.budget,
    body,
    purchase.map((id) => [id, size(id)]),
  ])
  useEffect(() => confirmOverride(''), [modal, guardKey])
  const newLines = purchase.filter(
    (id) => !shopBag.cart.some((row) => row.sku === id && row.size === size(id)),
  )
  function transfer() {
    if (missingSize) return M('profile')
    if (needsApproval && override !== guardKey) return
    shopBag.updateBag([
      ...shopBag.cart,
      ...newLines.map((id) => ({ sku: id, size: size(id), qty: 1 })),
    ])
    close()
    shopBag.show('cart')
  }
  const panel = modal === 'chat' || (modal === 'catalog' && !swap) ? modal : ''
  const compare = (a, k, on, label) =>
    a?.length ? (
      <article>
        <Look ids={a} t={t} result={result(a)} small />
        <h3>{label || t(...occasions[k])}</h3>
        <p>{a.map(name).join(' · ')}</p>
        <b>{money(cost(a, owned))}</b>
        <button className="secondary wide" onClick={on}>
          {t('Select', 'Chọn')}
        </button>
      </article>
    ) : null
  return (
    <>
      <ReceiptRecovery t={t} erase={erase} reloadMode={load} mode={mode} />
      <Storefront
        shopBag={shopBag}
        inStudio={inStudio}
        overlayOpen={!!modal}
        panel={panel}
        dismissPanel={close}
        collection={() => catalogFor('')}
        studioActions={{
          reset: () => apply({}, featured),
          fit: () => M('profile'),
          saved: () => M('saved'),
          bag: () => M('bag'),
          savedCount: saved.length + plans.length,
          purchaseCount: purchase.length,
        }}
        route={route}
        go={go}
        t={t}
        vi={vi}
        language={() => {
          V(!vi)
          store('vi', !vi)
        }}
        stylist={() => M('chat')}
        studio={studioProduct}
        brand={() => M('brand')}
        tint={tint}
        fit={{ body, update, selected, setSize }}
        trial={{
          t,
          photo,
          changePhoto: (f) => {
            if (photo) erase()
            setPhoto(f)
          },
          erase,
          cache,
          refresh,
          busy,
          setBusy,
          mode,
          load,
          pending: pending.current,
          deletion,
          retryErase: unlink,
          code,
          setCode: J,
        }}
      />
      {inStudio && (
        <>
          <main>
            <div className="studio">
              <div className="visual">
                <Look ids={ids} t={t} result={result(ids)} />
                <button
                  className="ico favorite"
                  aria-pressed={fav}
                  aria-label={t('Save look', 'Lưu bộ đồ')}
                  onClick={like}
                >
                  <Heart fill={fav ? 'currentColor' : 'none'} />
                </button>
                {both && (
                  <div className="switch">
                    {['a', 'b'].map((key, i) => {
                      let Icon = ocIcon[i ? look.second : look.first]
                      return (
                        <button key={key} aria-pressed={side === key} onClick={() => S(key)}>
                          <Icon />
                          {i ? second : first}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
              <div className="editor">
                <div className="flex eyebrow">
                  <small>
                    {both
                      ? q.repeat
                        ? t('Wear it twice', 'Mặc lại cùng một bộ')
                        : t('One change collection', 'Đổi một món')
                      : t('Your outfit', 'Bộ đồ của bạn')}
                  </small>
                  <button className="subtle" onClick={() => M('plan')}>
                    <SlidersHorizontal />
                    {t('Edit plan', 'Sửa lịch')}
                  </button>
                </div>
                <h1>
                  {first}
                  {both ? (
                    <>
                      <em>{t(' to ', ' đến ')}</em>
                      {second.toLowerCase()}
                    </>
                  ) : null}
                </h1>
                <p className="intro">{pairText}</p>
                {prev && (q.repeat || q.exclude?.length > 0) && (
                  <button onClick={undo} className="link undo">
                    <RefreshCcw />
                    {t('Undo plan change', 'Hoàn tác đổi bộ')}
                  </button>
                )}
                <button
                  className={'planCost ' + (both ? 'bill' : '')}
                  onClick={() => M('bag')}
                  aria-live="polite"
                >
                  {both ? (
                    <>
                      <span>
                        {first}
                        <b>{money(cost(look.a, owned))}</b>
                      </span>
                      <span>
                        {t('Extra for ', 'Thêm cho ') + second.toLowerCase()}
                        <b>+{money(extra)}</b>
                      </span>
                    </>
                  ) : (
                    <span>
                      {t('To buy', 'Cần mua')}
                      <b>{purchase.length}</b>
                    </span>
                  )}
                  <span>
                    {t('Total', 'Tổng cộng')}
                    <b>{money(moneyTotal)}</b>
                  </span>
                </button>
                <div className="planTools">
                  <button aria-label={headings.bag} onClick={() => M('bag')}>
                    <ListChecks />
                    {headings.bag} · {purchase.length}
                  </button>
                  <button aria-label={headings.saved} onClick={() => M('saved')}>
                    <Bookmark />
                    {headings.saved} · {saved.length + plans.length}
                  </button>
                </div>
                <div className="rowhead">
                  <small>
                    {t(...occasions[oc])} · {money(cost(ids, owned))}
                  </small>
                  <button className="link" onClick={() => M('profile')}>
                    <Ruler />
                    {t('Find my size', 'Chọn cỡ')}
                  </button>
                </div>
                <div className="pieces">
                  {showIds(ids).map((id) => {
                    const p = byId[id]
                    return (
                      <div key={id} className="row">
                        <button
                          className="rowlink"
                          onClick={() => {
                            W(id)
                            M('item')
                          }}
                        >
                          <ProductImg p={p} t={t} />
                          <span className="info">
                            <small>
                              {p.brand}
                              {size(id) ? ' · ' + size(id) : ''}
                            </small>
                            <strong>{name(id)}</strong>
                            <span>{owned.includes(id) ? t('Owned', 'Đã có') : money(p.price)}</span>
                          </span>
                        </button>
                        <button
                          className="subtle swap"
                          onClick={() => catalogFor(p.category)}
                          aria-label={t('Swap ', 'Đổi ') + name(id)}
                        >
                          <ArrowLeftRight />
                          <span>{t('Swap', 'Đổi')}</span>
                        </button>
                      </div>
                    )
                  })}
                </div>
                {ids.length === 2 && (
                  <button className="link extra" onClick={() => catalogFor('outer')}>
                    <Plus />
                    {t('Add a layer', 'Thêm áo khoác')}
                  </button>
                )}
                {(conflict || budgetIssue) && (
                  <button className="warning" onClick={() => M(conflict ? 'profile' : 'plan')}>
                    {conflict
                      ? t('Size conflict · replan', 'Lệch cỡ · phối lại')
                      : t('Over budget · replan', 'Vượt ngân sách · phối lại')}
                  </button>
                )}
                {canPreview && !conflict && !budgetIssue && (
                  <button className="previewChoice studioQuick" onClick={() => tryOn(partial)}>
                    <b>
                      {t('Preview within your allowance', 'Thử trong hạn mức')} · {room}{' '}
                      {t(room === 1 ? 'credit' : 'credits', 'lượt')}
                    </b>
                    <span>
                      {queue
                        .slice(0, partial)
                        .map((item) =>
                          typeof item === 'string' ? name(item) : t(item.en, item.vi),
                        )
                        .join(' + ')}
                    </span>
                  </button>
                )}
                <div className="call">
                  <button className="primary grow" onClick={tryOn}>
                    {conflict || budgetIssue ? (
                      <>
                        <RefreshCcw />
                        {t('Fix look', 'Sửa bộ đồ')}
                      </>
                    ) : (
                      <>
                        <Camera />
                        {t('Try on me', 'Thử trên ảnh')}
                      </>
                    )}
                  </button>
                  <button className="secondary" onClick={() => M('compare')}>
                    <GalleryHorizontalEnd />
                    {t('Compare', 'So sánh')}
                  </button>
                </div>
                <button className="ask" onClick={() => M('chat')}>
                  <Sparkles />
                  {t('Ask the stylist', 'Hỏi trợ lý phối đồ')}
                </button>
              </div>
            </div>
            <div className="browse">
              <div className="flex">
                <h2>{t('Dress for the occasion', 'Phối đồ theo dịp')}</h2>
                <button onClick={() => catalogFor('')} className="link">
                  {t('Browse all pieces', 'Xem tất cả')}
                </button>
              </div>
              <div className="edits">
                {Object.entries(occasions).map(([k, s], i) => {
                  let id = ['t2', 't4', 'b5', 'b6', 'o5'][i]
                  return (
                    <button key={k} onClick={() => choose(k)}>
                      <span>{t(...s)}</span>
                      <img loading="lazy" src={byId[id].thumb} alt="" />
                    </button>
                  )
                })}
              </div>
            </div>
            <footer>
              <EraseNotice t={t} state={deletion} retry={unlink} />
              <span>
                Nếp ·{' '}
                {t('Demo collection · Fictional labels', 'Bộ sưu tập thử nghiệm · Hãng hư cấu')}
              </span>
              <button className="link" onClick={() => M('brand')}>
                {t('For labels', 'Cho thương hiệu')}
              </button>
              {photo && (
                <span>
                  {t(
                    'Clearing unlinks results across all Nếp tabs in this browser.',
                    'Xóa sẽ gỡ liên kết kết quả ở mọi thẻ Nếp trên trình duyệt này.',
                  )}
                </span>
              )}
              {photo && (
                <button className="link" onClick={erase}>
                  <Trash2 />
                  {t('Clear photo & results', 'Xóa ảnh và kết quả')}
                </button>
              )}
            </footer>
          </main>
        </>
      )}
      {modal && (
        <Sheet
          key={modal + swap}
          title={headings[modal]}
          close={close}
          t={t}
          big={['compare', 'catalog'].includes(modal)}
          panel={panel}
          kind={modal}
        >
          {['plan', 'chat'].includes(modal) && (
            <Planner
              look={look}
              t={t}
              q={q}
              draft={draft}
              apply={apply}
              chat={modal === 'chat'}
              back={(filters) => {
                D(filters)
                catalogFor('')
              }}
            />
          )}
          {modal === 'catalog' && (
            <Catalog
              t={t}
              q={draft.first ? { ...draft, body: draft.body || body, owned } : q}
              side={side}
              ids={ids}
              swap={swap}
              setModal={(name, filters) => {
                D(filters)
                sw('')
                M(name)
              }}
              owned={owned}
              toggleOwned={toggleOwned}
              apply={(f, o) => {
                apply(f, o)
                if (side === 'b' && swap && o.b.length) S('b')
              }}
            />
          )}
          {modal === 'profile' && (
            <Profile
              look={look}
              q={q}
              apply={apply}
              t={t}
              all={all}
              body={body}
              selected={selected}
              setSize={setSize}
              update={update}
              open={M}
            />
          )}
          {modal === 'brand' && <Brand t={t} />}
          {modal === 'try' && (
            <Try
              initialCount={affordable}
              addons={addons}
              setAddons={setAddons}
              reloadMode={load}
              {...{ t, ids, photo, code, erase, mode, refresh, busy, setBusy }}
              cache={cache.current}
              changePhoto={(f) => {
                if (photo) erase()
                setPhoto(f)
              }}
              pending={pending.current}
              deletion={deletion}
              retryErase={unlink}
              setCode={J}
              open={M}
            />
          )}
          {modal === 'saved' && (
            <>
              {snapshot && (
                <button
                  className="primary wide saveBoth"
                  onClick={() =>
                    savePlans([
                      snapshot,
                      ...plans.filter((o) => savedKey(o) !== savedKey(snapshot)),
                    ])
                  }
                >
                  <Bookmark />
                  {plans.some((o) => savedKey(o) === savedKey(snapshot))
                    ? t('Update saved plan', 'Cập nhật lịch đã lưu')
                    : t('Save both occasions', 'Lưu cả hai dịp')}
                </button>
              )}
              {!!plans.length && (
                <>
                  <h3>{t('Saved plans', 'Lịch đã lưu')}</h3>
                  <p>
                    {t(
                      'Includes both looks and planning constraints. Uses your current measurements and owned pieces.',
                      'Lưu hai bộ và điều kiện phối. Dùng số đo và đồ đã có hiện tại.',
                    )}
                  </p>
                  {plans.map((o) => (
                    <article className="savedPlan" key={savedKey(o)}>
                      <b>
                        {t(...occasions[o.first])} · {t(...occasions[o.second])}
                      </b>
                      <div className="planThumbs">
                        {unique(o.a, o.b).map((id) => (
                          <ProductImg key={id} p={byId[id]} t={t} />
                        ))}
                      </div>
                      <p>
                        {t('Current total', 'Tổng hiện tại')} {money(total(o, owned))}
                        {o.filters.budget != null &&
                          ' · ' + t('Budget ', 'Ngân sách ') + money(o.filters.budget)}
                      </p>
                      <div className="flex">
                        <button
                          className="secondary grow restorePlan"
                          onClick={() => {
                            apply(o.filters, o)
                            S(o.side)
                          }}
                        >
                          {t('Restore plan', 'Mở lại lịch')}
                        </button>
                        <button
                          className="ico"
                          aria-label={t('Remove saved plan', 'Xóa lịch đã lưu')}
                          onClick={() => savePlans(plans.filter((x) => x !== o))}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    </article>
                  ))}
                </>
              )}
              {!saved.length && !plans.length && (
                <p>
                  {t(
                    'Tap the heart on a look to keep the pieces here. Photos are never saved to this list.',
                    'Nhấn tim để lưu bộ đồ tại đây. Không lưu ảnh cá nhân.',
                  )}
                </p>
              )}
              <div className="grid2">
                {saved.map((o) => (
                  <div key={keyFor(o.a)}>{compare(o.a, o.first, () => apply({}, o))}</div>
                ))}
              </div>
              <button className="primary wide" onClick={() => catalogFor('')}>
                {t('Explore collection', 'Xem bộ sưu tập')}
              </button>
            </>
          )}
          {modal === 'compare' && (
            <>
              {both && (
                <section className="summary">
                  <small>
                    {q.repeat
                      ? t('Wear it twice', 'Mặc lại cùng một bộ')
                      : t('One change', 'Đổi một món')}
                  </small>
                  <h3>{pairText}</h3>
                  <div className="flex">
                    <b>
                      {second} +{money(extra)}
                    </b>
                    <b>
                      {t('Total', 'Tổng')} {money(moneyTotal)}
                    </b>
                  </div>
                  <p className="muted overlapNote">
                    {t(
                      'The total counts shared pieces once and excludes pieces you own.',
                      'Tổng tiền chỉ tính món dùng chung một lần và bỏ qua đồ bạn đã có.',
                    )}
                  </p>
                </section>
              )}
              <div className="grid2 compareGrid">
                {compare(look.a, look.first, () => {
                  S('a')
                  close()
                })}
                {both
                  ? compare(look.b, look.second, () => {
                      S('b')
                      close()
                    })
                  : prev
                    ? compare(
                        prev[prev.side],
                        prev[prev.side === 'a' ? 'first' : 'second'],
                        () => apply(prev.filters, prev),
                        t('Previous', 'Bộ trước'),
                      )
                    : alt
                      ? compare(alt.a, alt.first, () => apply(q, alt), t('Alternative', 'Bộ khác'))
                      : null}
              </div>
              {both && (
                <section className="receipt">
                  <p>
                    <b>{t('Keep', 'Giữ lại')} · </b>
                    {look.a
                      .filter((id) => look.b.includes(id))
                      .map(name)
                      .join(', ')}
                  </p>
                  {Number.isFinite(list.min) && list.min < moneyTotal && (
                    <button className="link" onClick={() => apply(q, list.options[0])}>
                      {t('Use a lower-cost pairing', 'Chọn cặp tiết kiệm')} · {money(list.min)}
                    </button>
                  )}
                  <details>
                    <summary>{t('Preview steps', 'Số bước tạo ảnh')}</summary>
                    <p>
                      {layers(look.a, look.b)}{' '}
                      {t('distinct steps, compared with', 'bước khác nhau, thay vì')}{' '}
                      {look.a.length + look.b.length}.
                    </p>
                  </details>
                </section>
              )}
              <details>
                <summary>{t('Why these pieces work', 'Vì sao hợp nhau')}</summary>
                {ids.map((id) => (
                  <p key={id}>
                    <b>{name(id)}</b> · {why(byId[id], ids, oc, t)}
                  </p>
                ))}
              </details>
              {both && <Strategy t={t} list={list} q={q} current={look} apply={apply} />}
              {prev && both && (
                <button className="link" onClick={() => apply(prev.filters, prev)}>
                  {t('Restore previous look', 'Quay lại bộ trước')}
                </button>
              )}
              {alt && (!both || alt.spend >= moneyTotal) && (
                <>
                  <h3>{t('Alternative', 'Phương án khác')}</h3>
                  <div className="flex">
                    {unique(alt.a, alt.b).map((id) => (
                      <ProductImg p={byId[id]} key={id} t={t} />
                    ))}
                    <b className="push">{money(alt.spend)}</b>
                  </div>
                  <p>
                    {(alt.spend - moneyTotal > 0 ? '+' : '') + money(alt.spend - moneyTotal)} ·{' '}
                    {unique(alt.a, alt.b)
                      .map((id) => name(id) + ' ' + (size(id) || ''))
                      .join(', ')}
                  </p>
                  <button className="secondary wide" onClick={() => apply(q, alt)}>
                    {t('Use alternative', 'Chọn phương án khác')}
                  </button>
                </>
              )}
              <button className="primary wide" onClick={() => M('bag')}>
                {headings.bag} · {money(moneyTotal)}
              </button>
            </>
          )}
          {['item', 'bag'].includes(modal) && (
            <>
              <p>
                {t(
                  'Count each piece once. Mark anything you own to remove its cost. Label links open demo stores.',
                  'Mỗi món chỉ tính một lần. Đánh dấu đồ đã có để trừ chi phí. Liên kết mở cửa hàng mẫu.',
                )}
              </p>
              {modal === 'bag' && purchase.length > 0 && (
                <>
                  {needsApproval && (
                    <div className="purchaseGuard">
                      {budgetIssue && (
                        <p>
                          {t('Over budget by ', 'Vượt ngân sách ')}
                          <b>{money(moneyTotal - q.budget)}</b> · {money(moneyTotal)} /{' '}
                          {money(q.budget)}
                        </p>
                      )}
                      {mismatches.map((id) => (
                        <p key={id}>
                          {name(id)} · {size(id)}{' '}
                          {t('outside your measurements', 'không khớp số đo')}
                        </p>
                      ))}
                      <label className="consent">
                        <input
                          type="checkbox"
                          checked={override === guardKey}
                          onChange={(e) => confirmOverride(e.target.checked ? guardKey : '')}
                        />
                        {t(
                          'I reviewed these exceptions and want to proceed.',
                          'Tôi đã xem các điểm chưa khớp và vẫn muốn tiếp tục.',
                        )}
                      </label>
                    </div>
                  )}
                  <button
                    disabled={!missingSize && needsApproval && override !== guardKey}
                    className="primary wide transferBag"
                    onClick={transfer}
                  >
                    {missingSize
                      ? t('Check sizes before adding', 'Kiểm tra cỡ trước khi thêm')
                      : newLines.length
                        ? t('Add to shopping bag', 'Thêm vào giỏ') + ' · ' + newLines.length
                        : t('View shopping bag', 'Xem giỏ hàng')}
                  </button>
                </>
              )}
              {(modal === 'item' ? [which] : all).map((id) => {
                let p = byId[id],
                  a = advise(p, body, owned.includes(id))
                return (
                  <section className="fit" key={id}>
                    <div className="flex">
                      <ProductImg p={p} t={t} />
                      <div>
                        <small>{p.brand}</small>
                        <h3>{name(id)}</h3>
                        {money(p.price)}
                      </div>
                    </div>
                    <p>
                      {tint(p, t)} · {t(...labels[p.fit])} ·{' '}
                      {t(p.material, fabric[p.material] || p.material)}
                    </p>
                    <p>{why(p, ids.includes(id) ? ids : look[side === 'a' ? 'b' : 'a'], oc, t)}</p>
                    <button
                      className="chip"
                      aria-pressed={owned.includes(id)}
                      onClick={() => toggleOwned(id)}
                    >
                      {owned.includes(id) && <Check />}
                      {t('Already own', 'Tôi đã có')}
                    </button>
                    <button className="subtle" onClick={() => M('profile')}>
                      <Ruler />
                      {size(id) || t('Choose size', 'Chọn cỡ')}
                    </button>
                    {a.state === 'conflict' && (
                      <p className="warning">
                        {a.unavailable
                          ? t('Your matching size is sold out.', 'Cỡ phù hợp đã hết hàng.')
                          : t('No size covers your measurements', 'Không cỡ nào khớp')}
                      </p>
                    )}
                    {!owned.includes(id) && (
                      <Without
                        t={t}
                        q={q}
                        look={look}
                        id={id}
                        cache={cache.current}
                        apply={apply}
                      />
                    )}
                    {!owned.includes(id) &&
                      !!size(id) &&
                      p.chart.some((row) => row.label === size(id) && row.units > 0) &&
                      (!needsApproval || override === guardKey) && (
                        <a
                          target="_blank"
                          rel="noreferrer"
                          className="secondary wide"
                          href={
                            p.url +
                            '?lang=' +
                            (vi ? 'vi' : 'en') +
                            '&size=' +
                            encodeURIComponent(size(id))
                          }
                        >
                          {t('Shop', 'Mua tại')} {p.brand}
                          <ExternalLink />
                        </a>
                      )}
                  </section>
                )
              })}
              <button
                className="primary wide"
                onClick={() => (modal === 'item' ? M('bag') : close())}
              >
                {modal === 'item' ? headings.bag : t('Back to studio', 'Về phòng thử')} ·{' '}
                {money(moneyTotal)}
              </button>
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
