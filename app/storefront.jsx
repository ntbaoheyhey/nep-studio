'use client'

import { useEffect, useState, useRef, useLayoutEffect } from 'react'
import { NavigationLinks, SiteHeader } from './navigation'
import { ShopIntro } from './shop-intro'
import {
  Search,
  ShoppingBag,
  Heart,
  UserRound,
  Plus,
  Minus,
  X,
  SlidersHorizontal,
  ChevronLeft,
  Trash2,
  Ruler,
  Shirt,
  ExternalLink,
  Layers,
} from 'lucide-react'
import { catalog, byId, occasions, labels, fabric, sizes } from '../lib/catalog.mjs'
import { advise, fold, outsideChart } from '../lib/engine.mjs'
import { addLine, replaceVariant } from '../lib/wardrobe.mjs'
import { availableUnits } from '../lib/stock.mjs'
import { colors, matchesVariant } from '../lib/shop-filters.mjs'
import { dims } from '../lib/validate.mjs'
import { Sheet, money } from './ui'
import { EraseNotice } from './try-feedback'
import { Try, Wardrobe, warmTry, warmWardrobe } from './deferred'

export const order = [
  't1',
  'b1',
  'o1',
  't2',
  'b3',
  't6',
  'o2',
  'b5',
  't4',
  'b2',
  'o5',
  'b6',
  't3',
  'o3',
  't5',
  'b4',
  'o6',
  'o4',
]
const category = {
  all: ['All', 'Tất cả'],
  top: ['Tops', 'Áo'],
  bottom: ['Bottoms', 'Quần & váy'],
  outer: ['Outerwear', 'Áo khoác'],
}
const descriptions = {
  t1: [
    'A close rib and high neckline balance wide trousers. Tuck it in to show the pleats.',
    'Gân dệt mảnh, cổ tròn cao. Sơ vin với quần ống rộng để lộ đường xếp ly.',
  ],
  t2: [
    'A relaxed collar and long sleeves. Roll the cuffs and pair with a straight skirt.',
    'Cổ bẻ, tay dài, dáng suông. Xắn nhẹ cổ tay và phối cùng chân váy đứng.',
  ],
  t3: [
    'A soft, clean crew neck to layer under denim or a tailored blazer.',
    'Áo thun cổ tròn mềm, dễ mặc bên trong áo denim hoặc blazer.',
  ],
  t4: [
    'The asymmetric neckline works well with a clean, high waistband.',
    'Đường cổ lệch vai tạo điểm nhấn khi phối với quần hay váy cạp cao.',
  ],
  t5: [
    'A fine knit for cooler days. The soft green sits well against warm neutrals.',
    'Len mỏng cho ngày se lạnh. Tông xanh dịu hợp với các màu trung tính ấm.',
  ],
  t6: [
    'A V-neck wrap with a tie waist. Keep the bottom simple to show the knot.',
    'Cổ chữ V, thắt dây eo. Phối với quần trơn để làm nổi bật nút thắt.',
  ],
  b1: [
    'Soft pleats open into a wide leg. Try a fitted knit or a tucked-in shirt.',
    'Ly mềm xòe nhẹ thành ống rộng. Phối cùng áo len ôm hoặc sơ mi sơ vin.',
  ],
  b2: [
    'A straight, below-the-knee cut with a high waist. Balance it with a loose shirt.',
    'Dáng đứng, cạp cao, dài qua gối. Cân đối với sơ mi phom rộng.',
  ],
  b3: [
    'Straight legs in a pale wash. Try a saturated knit for contrast.',
    'Jeans xanh nhạt, ống đứng. Thử phối với áo dệt đậm màu.',
  ],
  b4: [
    'A tailored straight leg and high waist work with short or tucked tops.',
    'Quần cạp cao, ống đứng, hợp áo ngắn hoặc sơ vin gọn.',
  ],
  b5: [
    'The satin catches light as it moves. A matte cotton top softens the sheen.',
    'Chân váy satin bắt sáng theo bước chân, hài hòa cùng áo cotton lì.',
  ],
  b6: [
    'Light pleats give these linen shorts room to move on warm days.',
    'Nếp ly nhẹ giúp quần lanh thoải mái khi đi lại ngày nắng.',
  ],
  o1: [
    'Slim lapels frame the layer underneath. Wear open over a fine knit.',
    'Ve áo nhỏ để lộ lớp trong. Mặc mở trên áo dệt mỏng.',
  ],
  o2: [
    'A short hem and open front work especially well with a high-waisted skirt.',
    'Vạt áo ngắn, mở phía trước, đặc biệt hợp với chân váy cạp cao.',
  ],
  o3: [
    'A short belted layer for breezy evenings. Wear open over a simple top.',
    'Áo khoác ngắn có đai cho buổi chiều lộng gió. Mặc ngoài áo trơn.',
  ],
  o4: [
    'A single-breasted black blazer to wear open over an evening top.',
    'Blazer đen một hàng khuy, mặc mở ngoài áo dự tiệc.',
  ],
  o5: [
    'An indigo jacket that adds structure to a soft skirt or a plain tee.',
    'Áo khoác xanh chàm tạo phom cho váy mềm hoặc áo thun trơn.',
  ],
  o6: [
    'Airy linen with a fine stripe. Wear open over a tank on sunny days.',
    'Sơ mi lanh kẻ mảnh, thoáng nhẹ, có thể khoác ngoài áo sát nách.',
  ],
}
const shades = new Map(catalog.map((item) => [item.color, item.hex]))
function ColorLabel({ tone, t }) {
  const group = colors[tone]
  return (
    <>
      <span className="toneSamples" aria-hidden="true">
        {group.shades.slice(0, 2).map((name) => (
          <i key={name} style={{ background: shades.get(name) }} />
        ))}
      </span>
      {t(...group.label)}
    </>
  )
}

function remember(key, value) {
  try {
    localStorage.setItem('nep:store:' + key, JSON.stringify(value))
  } catch {}
}
function retrieve(key) {
  try {
    let a = JSON.parse(localStorage.getItem('nep:store:' + key))
    return Array.isArray(a) ? a : []
  } catch {
    return []
  }
}

function Measurements({ t, body, update, close }) {
  const [f, set] = useState(body)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        update(f)
        close()
      }}
    >
      <p>
        {t(
          'Enter your body measurements in cm. They stay on this device.',
          'Nhập số đo cơ thể theo cm. Số đo chỉ lưu trên máy này.',
        )}
      </p>
      <div className="grid3">
        {['chest', 'waist', 'hips'].map((k) => (
          <label key={k}>
            {t(...labels[k])}
            <input
              inputMode="decimal"
              type="number"
              min="30"
              max="240"
              step=".1"
              placeholder="cm"
              value={f[k] || ''}
              onChange={(e) => set({ ...f, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="chips fitOptions">
        {['slim', 'regular', 'relaxed'].map((k) => (
          <button
            type="button"
            className="chip"
            key={k}
            aria-pressed={(f.fit || 'regular') === k}
            onClick={() => set({ ...f, fit: k })}
          >
            {t(...labels[k])}
          </button>
        ))}
      </div>
      <button className="primary wide">{t('Save my fit', 'Lưu số đo')}</button>
      <button
        type="button"
        className="link wide"
        onClick={() => {
          update({})
          close()
        }}
      >
        {t('Delete measurements', 'Xóa số đo')}
      </button>
    </form>
  )
}

export function useShopBag() {
  const [drawer, show] = useState(''),
    [cart, setCart] = useState([])
  useEffect(() => {
    setCart(
      retrieve('bag').filter(
        (x) =>
          typeof x?.sku === 'string' &&
          byId[x.sku]?.chart?.some((r) => r.label === x.size) &&
          Number.isInteger(x.qty) &&
          x.qty > 0 &&
          x.qty <= 9,
      ),
    )
  }, [])
  const updateBag = (a) => {
    setCart(a)
    remember('bag', a)
  }
  return { cart, updateBag, drawer, show }
}
export default function Storefront({
  shopBag,
  route,
  inStudio,
  overlayOpen,
  panel,
  dismissPanel,
  collection,
  studioActions,
  go,
  t,
  vi,
  language,
  stylist,
  studio,
  brand,
  tint,
  fit,
  trial,
}) {
  const { cart, updateBag, drawer, show } = shopBag
  const quick = useRef('')
  const [dress, setDress] = useState({})
  const [reviewOnly, setReviewOnly] = useState(false)
  const [sampleEntry, showSample] = useState(false)
  useEffect(() => {
    if (!wardrobe) showSample(false)
  }, [route])
  const [cat, setCat] = useState('all'),
    [occ, setOcc] = useState(''),
    [tones, setTones] = useState([]),
    [inStock, setInStock] = useState(''),
    [sort, setSort] = useState('edit'),
    [query, search] = useState(''),
    [searching, toggleSearch] = useState(false)
  const [stars, fav] = useState([]),
    [favoriteOnly, only] = useState(false),
    [label, setLabel] = useState('')
  const [msg, note] = useState(''),
    [pair, setPair] = useState([]),
    [kept, keep] = useState([])
  const stored = useRef([]),
    restore = useRef(0),
    prev = useRef(route)
  const searchBox = useRef(null),
    listStart = useRef(null)
  const requestSearch = useRef(false)
  const returnItem = useRef(null)
  const { body, update, selected, setSize } = fit
  const { photo, cache, busy, erase, load, pending } = trial
  const [part, id] = route.split('/'),
    p = byId[id]?.id ? byId[id] : null
  const wardrobe = part === 'wardrobe' && !!p
  const name = (x) => t(x.en, x.vi)
  const tryLabel = t('Try on me', 'Thử trên ảnh')
  const mixLabel = t('Mix & match', 'Phối đồ sẵn có')
  const size = p ? selected[id] || advise(p, body).row?.label || '' : ''
  const advice = p ? advise(p, body) : null
  const outside = p ? outsideChart(p, body, size) : []
  const [confirmed, confirmSize] = useState('')
  const [approvedLines, setApprovedLines] = useState({})
  useEffect(() => setApprovedLines({}), [body, drawer])
  const choiceKey = JSON.stringify([id, size, body])
  const needsConfirmation = outside.length > 0 && confirmed !== choiceKey
  useEffect(() => confirmSize(''), [choiceKey, route])
  const count = cart.reduce((n, r) => n + r.qty, 0)
  const total = cart.reduce((n, r) => n + r.qty * byId[r.sku].price, 0)
  const open = (newRoute) => {
    if (busy) return
    if (!p && !inStudio) {
      restore.current = newRoute === 'shop' ? 0 : window.scrollY
      returnItem.current =
        newRoute.startsWith('product/') || newRoute.startsWith('wardrobe/')
          ? newRoute.split('/')[1]
          : null
    }
    show('')
    note('')
    go(newRoute)
  }
  useEffect(() => {
    fav(retrieve('star').filter((k) => typeof k === 'string' && !!byId[k]?.id))
    return () => {
      for (const x of stored.current) URL.revokeObjectURL(x.thumb)
      for (const k of Object.keys(cache.current)) {
        if (stored.current.some((x) => k.includes(x.fingerprint))) {
          URL.revokeObjectURL(cache.current[k].src)
          delete cache.current[k]
        }
      }
    }
  }, [])
  useLayoutEffect(() => {
    show('')
    note('')
    setPair([])
    if (p && part === 'product' && quick.current === id) {
      quick.current = ''
      startTry([])
    }
    if (prev.current !== route) {
      prev.current = route
      if (part === 'shop') {
        const y = restore.current
        window.scrollTo(0, y)
        if (returnItem.current && !requestSearch.current) {
          const target = document.querySelector('[data-sku="' + returnItem.current + '"] .itemOpen')
          target?.focus({ preventScroll: true })
        }
        returnItem.current = null
        // The framework schedules its hash scroll for the next frame on WebKit.
        // Settle before paint and cancel on a subsequent route change.
        if (y > 0) {
          const frame = requestAnimationFrame(() => {
            if (window.scrollY === 0) window.scrollTo(0, y)
          })
          return () => cancelAnimationFrame(frame)
        }
      } else {
        window.scrollTo(0, 0)
        document.getElementById('product-title')?.focus({ preventScroll: true })
      }
    }
  }, [route])
  useLayoutEffect(() => {
    if (requestSearch.current && searching && route === 'shop') {
      requestSearch.current = false
      searchBox.current?.focus({ preventScroll: true })
    }
  }, [searching, route])
  // A filter applied while deep in a grid must show its first matching row.
  const filterKey = JSON.stringify([cat, occ, label, sort, query, tones, inStock])
  const lastFilter = useRef(filterKey)
  useLayoutEffect(() => {
    if (lastFilter.current === filterKey) return
    lastFilter.current = filterKey
    const anchor = listStart.current
    if (route !== 'shop' || !anchor) return
    const offset =
      anchor.getBoundingClientRect().top -
      document.querySelector('.siteHeader').getBoundingClientRect().bottom
    if (offset < 0) window.scrollBy(0, offset)
  }, [filterKey, route])
  function removePhotos(ids) {
    for (const x of stored.current.filter((v) => ids.includes(v.fingerprint)))
      URL.revokeObjectURL(x.thumb)
    for (const k of Object.keys(cache.current))
      if (ids.some((f) => k.includes(f))) {
        URL.revokeObjectURL(cache.current[k].src)
        delete cache.current[k]
      }
    stored.current = stored.current.filter((x) => !ids.includes(x.fingerprint))
    keep(stored.current)
    setDress((old) =>
      Object.fromEntries(Object.entries(old).filter(([k]) => !ids.includes(k.split('|')[0]))),
    )
    setPair([])
    for (const key of pending.keys()) if (ids.some((id) => key.includes(id))) pending.delete(key)
  }
  function addPhotos(list) {
    stored.current = list
    keep(list)
  }
  function clearAll() {
    removePhotos(stored.current.map((r) => r.fingerprint))
    erase()
  }
  const toggle = (id) => {
    const a = stars.includes(id) ? stars.filter((k) => k !== id) : [id, ...stars]
    fav(a)
    remember('star', a)
  }
  function add() {
    if (needsConfirmation) return
    if (!p || !size) {
      note(t('Choose a size to add this piece.', 'Hãy chọn cỡ để thêm vào giỏ.'))
      document.getElementById('store-sizes')?.focus()
      return
    }
    const units = availableUnits(p, size)
    if (!units || cart.some((x) => x.sku === id && x.size === size && x.qty >= units)) {
      note(t('No more units of this size are available.', 'Cỡ này không còn thêm hàng.'))
      return
    }
    updateBag(addLine(cart, id, size))
    note('')
    show('cart')
  }
  const close = () => {
    if (!busy) show('')
  }
  function toggleColor(key) {
    setTones((current) =>
      current.includes(key) ? current.filter((k) => k !== key) : [...current, key],
    )
  }
  function reset() {
    setTones([])
    setInStock('')
    setCat('all')
    search('')
    setOcc('')
    setLabel('')
    only(false)
    setSort('edit')
    toggleSearch(false)
  }
  function startTry(mine, blocked = false) {
    if (busy) return
    setReviewOnly(blocked)
    setPair(mine)
    load()
    show('render')
  }
  function finish() {
    show('')
    setPair([])
    open('product/' + id)
  }
  const refinements = Boolean(occ || label || sort !== 'edit' || tones.length || inStock)
  const term = fold(query.trim())
  const products = order
    .map((k) => byId[k])
    .filter(
      (x) =>
        (cat === 'all' || cat === x.category) &&
        (!favoriteOnly || stars.includes(x.id)) &&
        (!occ || x.occasions.includes(occ)) &&
        (!label || label === x.brand) &&
        matchesVariant(x, tones, inStock) &&
        (!term ||
          fold(
            [x.brand, x.en, x.vi, tint(x, t), x.color, x.material, fabric[x.material]].join(' '),
          ).includes(term)),
    )
  if (sort !== 'edit')
    products.sort((a, b) => (sort === 'low' ? a.price - b.price : b.price - a.price))
  const drawerTitle = {
    stars: t('Saved pieces', 'Món đã lưu'),
    cart: t('Shopping bag', 'Giỏ hàng'),
    fit: t('My fit', 'Số đo của tôi'),
    render: tryLabel,
    menu: t('Menu', 'Trình đơn'),
    filters: t('Filter & sort', 'Lọc và sắp xếp'),
  }
  const heart = (x) => (
    <button
      className="ico starItem"
      aria-label={t('Save ', 'Lưu ') + name(x)}
      aria-pressed={stars.includes(x.id)}
      onClick={() => toggle(x.id)}
    >
      <Heart fill={stars.includes(x.id) ? 'currentColor' : 'none'} />
    </button>
  )
  const current = panel || (inStudio ? 'studio' : 'shop')
  function activate(key) {
    if (busy) return
    close()
    if (panel) {
      dismissPanel()
      if (key === current || key === route) return
    }
    switch (key) {
      case 'home':
        returnItem.current = null
        if (inStudio) return studioActions.reset()
        reset()
        restore.current = 0
        return open('shop')
      case 'shop':
        returnItem.current = null
        if (!inStudio && !p) reset()
        restore.current = 0
        return open('shop')
      case 'studio':
        return open('studio')
      case 'catalog':
        return collection()
      case 'chat':
        return stylist()
      case 'fit':
        return inStudio ? studioActions.fit() : show('fit')
      case 'menu':
        return show('menu')
      case 'search': {
        const next = inStudio || !!p || !searching
        requestSearch.current = next
        if (!next) search('')
        toggleSearch(next)
        restore.current = 0
        return open('shop')
      }
      case 'saved':
        if (inStudio) return show('stars')
        returnItem.current = null
        reset()
        only(!favoriteOnly)
        restore.current = 0
        return open('shop')
      case 'bag':
        return show('cart')
    }
  }
  return (
    <>
      <SiteHeader
        {...{ t, vi, language, current, activate }}
        studio={inStudio}
        searching={route === 'shop' && searching}
        favoriteOnly={!inStudio && favoriteOnly}
        saved={stars.length}
        bag={count}
      />
      <div className={inStudio ? 'studioDrawers' : 'store'}>
        {!inStudio && (
          <main id="store-main">
            {!p ? (
              <section
                className="shopList"
                aria-label={t('Product collection', 'Danh sách sản phẩm')}
              >
                {!searching && (
                  <ShopIntro
                    t={t}
                    mode={trial.mode}
                    saved={favoriteOnly}
                    sample={
                      !kept.length ||
                      (kept.length === 2 &&
                        kept.every((x) => x.sample) &&
                        kept.some((x) => x.kind === 'jeans') &&
                        kept.some((x) => x.kind === 'cardigan'))
                    }
                    start={() => {
                      showSample(true)
                      open('wardrobe/t1')
                    }}
                    studio={() => open('studio')}
                  />
                )}
                {searching && <h1 className="searchTitle">{t('Search', 'Tìm kiếm')}</h1>}
                {searching && (
                  <div className="storeSearch">
                    <Search />
                    <input
                      ref={searchBox}
                      type="search"
                      value={query}
                      placeholder={t(
                        'Search by item, color or label',
                        'Tìm sản phẩm, màu hoặc hãng',
                      )}
                      aria-label={t('Search products', 'Tìm sản phẩm')}
                      onChange={(e) => search(e.target.value)}
                    />
                    <button
                      className="ico"
                      aria-label={t('Close search', 'Đóng tìm kiếm')}
                      onClick={() => {
                        search('')
                        toggleSearch(false)
                      }}
                    >
                      <X />
                    </button>
                  </div>
                )}
                <div className="catalogueStart" ref={listStart} aria-hidden="true" />
                <div className="catalogueBar">
                  <div className="catTabs" role="group" aria-label={t('Category', 'Danh mục')}>
                    {Object.entries(category).map(([k, v]) => (
                      <button key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>
                        {t(...v)}
                      </button>
                    ))}
                  </div>
                  <span className="foundCount" aria-live="polite">
                    {products.length} {t(products.length === 1 ? 'piece' : 'pieces', 'món')}
                  </span>
                  <button
                    onClick={() => show('filters')}
                    className="filterNav"
                    aria-label={drawerTitle.filters}
                  >
                    <SlidersHorizontal />
                    <span>{drawerTitle.filters}</span>
                    {refinements && <i />}
                  </button>
                </div>
                {(refinements || favoriteOnly) && (
                  <div className="chips appliedFilters">
                    {tones.map((tone) => (
                      <button key={tone} className="chip" onClick={() => toggleColor(tone)}>
                        <ColorLabel t={t} tone={tone} />
                        <X aria-hidden="true" />
                      </button>
                    ))}
                    {inStock && (
                      <button className="chip" onClick={() => setInStock('')}>
                        {t('Size', 'Cỡ')} {inStock}
                        <X aria-hidden="true" />
                      </button>
                    )}
                    {sort !== 'edit' && (
                      <button className="chip" onClick={() => setSort('edit')}>
                        {sort === 'low'
                          ? t('Lowest price first', 'Giá tăng dần')
                          : t('Highest price first', 'Giá giảm dần')}
                        <X aria-hidden="true" />
                      </button>
                    )}
                    {occ && (
                      <button className="chip" onClick={() => setOcc('')}>
                        {t(...occasions[occ])}
                        <X />
                      </button>
                    )}
                    {label && (
                      <button className="chip" onClick={() => setLabel('')}>
                        {label}
                        <X />
                      </button>
                    )}
                    <button className="link" onClick={reset}>
                      {t('Clear filters', 'Bỏ bộ lọc')}
                    </button>
                  </div>
                )}
                {!products.length ? (
                  <div className="empty">
                    <Shirt />
                    <h2>
                      {favoriteOnly
                        ? t('No saved pieces here', 'Chưa có món đã lưu')
                        : t('No matching pieces', 'Chưa có món phù hợp')}
                    </h2>
                    <button className="secondary" onClick={reset}>
                      {t('View collection', 'Xem bộ sưu tập')}
                    </button>
                  </div>
                ) : (
                  <div className="itemGrid">
                    {products.map((x, i) => (
                      <article className="shopItem" key={x.id} data-sku={x.id}>
                        <button
                          className="itemOpen"
                          onClick={() => open('product/' + x.id)}
                          aria-label={name(x)}
                          aria-describedby={'price-' + x.id}
                          title={tint(x, t)}
                        >
                          <span className="itemFrame">
                            <img
                              src={x.thumb}
                              alt={name(x)}
                              loading={i < 2 ? 'eager' : 'lazy'}
                              decoding="async"
                              fetchPriority="low"
                            />
                          </span>
                        </button>
                        <span className="skuInfo">
                          <small>{x.brand}</small>
                          <strong>{name(x)}</strong>
                          <span id={'price-' + x.id}>{money(x.price)}</span>
                          <i style={{ background: x.hex }} aria-hidden="true" />
                        </span>
                        {heart(x)}
                        <button
                          className="quickPair quickTry"
                          onPointerEnter={warmTry}
                          onFocus={warmTry}
                          aria-label={tryLabel + ' · ' + name(x)}
                          onClick={() => {
                            quick.current = x.id
                            open('product/' + x.id)
                          }}
                        >
                          <UserRound aria-hidden="true" />
                          <span>{tryLabel}</span>
                        </button>
                        <button
                          className="quickPair"
                          onPointerEnter={warmWardrobe}
                          onFocus={warmWardrobe}
                          aria-label={mixLabel + ' · ' + name(x)}
                          onClick={() => open('wardrobe/' + x.id)}
                        >
                          <Layers aria-hidden="true" />
                          <span>{mixLabel}</span>
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <>
                <div className="crumbs">
                  <button onClick={() => open(wardrobe ? 'product/' + id : 'shop')}>
                    <ChevronLeft />
                    {wardrobe ? name(p) : t('Collection', 'Bộ sưu tập')}
                  </button>
                  <span>/</span>
                  <span>{wardrobe ? mixLabel : name(p)}</span>
                </div>
                {wardrobe ? (
                  <Wardrobe
                    key={id}
                    covered={overlayOpen || !!drawer}
                    {...{ dress, setDress, sampleEntry }}
                    t={t}
                    p={p}
                    owned={kept}
                    mode={trial.mode}
                    pending={pending}
                    save={addPhotos}
                    remove={removePhotos}
                    onTry={startTry}
                    cache={cache.current}
                    onProduct={() => open('product/' + id)}
                  />
                ) : (
                  <div className="pdp">
                    <div className="detailFrame">
                      <img src={p.image} alt={name(p)} fetchPriority="high" />
                      {heart(p)}
                    </div>
                    <div className="detailCopy">
                      <small>{p.brand}</small>
                      <h1 id="product-title" tabIndex={-1}>
                        {name(p)}
                      </h1>
                      <div className="detailPrice">
                        <b>{money(p.price)}</b>
                        <span>
                          <i style={{ background: p.hex }} />
                          {tint(p, t)}
                        </span>
                      </div>
                      <button
                        className="primary wide singleTry"
                        onPointerEnter={warmTry}
                        onFocus={warmTry}
                        onClick={() => startTry([])}
                      >
                        <UserRound aria-hidden="true" />
                        {cache.current[p.id]?.file
                          ? t('View result', 'Xem kết quả')
                          : pending.has(p.id)
                            ? t('Retrieve result · 0 new credits', 'Lấy lại kết quả · 0 lượt mới')
                            : tryLabel + t(' · 1 credit', ' · 1 lượt')}
                      </button>
                      <button
                        className="pairCTA"
                        onPointerEnter={warmWardrobe}
                        onFocus={warmWardrobe}
                        onClick={() => open('wardrobe/' + id)}
                      >
                        <span className="lens">
                          <Layers aria-hidden="true" />
                        </span>
                        <span>
                          <b>{mixLabel}</b>
                          <span>
                            {t(
                              'See it with 1–2 pieces you own, for free.',
                              'Phối miễn phí với 1–2 món bạn có.',
                            )}
                          </span>
                        </span>
                      </button>
                      <p className="desc">{t(...descriptions[id])}</p>
                      <div className="sizeTop">
                        <b>
                          {t('Size', 'Cỡ')}
                          {size ? ' · ' + size : ''}
                        </b>
                        <button className="link" onClick={() => show('fit')}>
                          <Ruler />
                          {t('Find my size', 'Tìm cỡ của tôi')}
                        </button>
                      </div>
                      <div className="sizeOptions" id="store-sizes" tabIndex={-1}>
                        {p.chart.map((x) => (
                          <button
                            key={x.label}
                            disabled={x.units === 0}
                            title={x.units === 0 ? t('Sold out', 'Hết hàng') : undefined}
                            aria-pressed={x.label === size}
                            onClick={() => {
                              setSize(id, x.label)
                              note('')
                            }}
                          >
                            {x.label}
                          </button>
                        ))}
                      </div>
                      {p.chart.some((x) => x.units === 0) && (
                        <p className="stockNote">
                          {t('Sold out', 'Hết hàng')} ·{' '}
                          {p.chart
                            .filter((x) => !x.units)
                            .map((x) => x.label)
                            .join(', ')}
                        </p>
                      )}
                      {advice.unavailable ? (
                        <p className="warning">
                          {t(
                            'The size matching your measurements is sold out.',
                            'Cỡ phù hợp với số đo của bạn đã hết hàng.',
                          )}
                        </p>
                      ) : advice.state === 'conflict' ? (
                        <p className="warning">
                          {t(
                            'No size matches every saved measurement. Check the chart before choosing.',
                            'Chưa có cỡ khớp tất cả số đo đã lưu. Hãy xem bảng cỡ trước khi chọn.',
                          )}
                        </p>
                      ) : (
                        advice.row && (
                          <p className="fitTip">
                            {t('Suggested', 'Gợi ý')} <b>{advice.row.label}</b> ·{' '}
                            {advice.details
                              .map((x) => t(...labels[x.field]) + ' ' + x.range.join('–') + ' cm')
                              .join(' · ')}
                          </p>
                        )
                      )}
                      {msg && (
                        <p className="warning" role="alert">
                          {msg}
                        </p>
                      )}
                      {!!outside.length && (
                        <div className="purchaseGuard">
                          <b>
                            {size} · {t('Outside the size chart', 'Ngoài khoảng số đo')}
                          </b>
                          {outside.map((d) => (
                            <p key={d.k}>
                              {t(...labels[d.k])} {d.value} cm · {size} {d.range.join('–')} cm
                            </p>
                          ))}
                          <label className="consent">
                            <input
                              type="checkbox"
                              checked={!needsConfirmation}
                              onChange={(e) => confirmSize(e.target.checked ? choiceKey : '')}
                            />
                            {t('Add this size anyway', 'Vẫn chọn cỡ này')}
                          </label>
                        </div>
                      )}
                      <button
                        disabled={needsConfirmation}
                        className="primary wide addLine"
                        onClick={add}
                      >
                        <ShoppingBag />
                        {t('Add to bag', 'Thêm vào giỏ')}
                      </button>
                      <div className="secondaryRow">
                        <button className="link" onClick={() => studio(p)}>
                          <Layers />
                          {t('Complete the look', 'Phối trọn bộ')}
                        </button>
                      </div>
                      <details className="shopChart">
                        <summary>{t('Size chart', 'Bảng cỡ')} · cm</summary>
                        <table>
                          <thead>
                            <tr>
                              <th>{t('Size', 'Cỡ')}</th>
                              {[...dims(p.category), 'length'].map((k) => (
                                <th key={k}>{t(...labels[k])}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {p.chart.map((r) => (
                              <tr key={r.label}>
                                <td>{r.label}</td>
                                {dims(p.category).map((k) => (
                                  <td key={k}>{r[k].join('–')}</td>
                                ))}
                                <td>{r.length}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </details>
                      <div className="detailsEnd">
                        {t(p.material, fabric[p.material] || p.material)} · {t(...labels[p.fit])} ·{' '}
                        {p.occasions.map((k) => t(...occasions[k])).join(', ')}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
            <footer>
              <EraseNotice t={t} state={trial.deletion} retry={trial.retryErase} />
              <span>
                Nếp · {t('Demo collection · Fictional labels', 'Bộ sưu tập mẫu · Nhãn hàng hư cấu')}
              </span>
              <button className="link" onClick={brand}>
                {t('For labels', 'Cho thương hiệu')}
              </button>
              {(photo || kept.length > 0) && (
                <span>
                  {t(
                    'Clearing unlinks results across all Nếp tabs in this browser.',
                    'Xóa sẽ gỡ liên kết kết quả ở mọi thẻ Nếp trên trình duyệt này.',
                  )}
                </span>
              )}
              {(photo || kept.length > 0) && (
                <button className="link" onClick={clearAll}>
                  <Trash2 />
                  {t('Clear photos & previews', 'Xóa ảnh và kết quả')}
                </button>
              )}
            </footer>
          </main>
        )}
        {drawer && (
          <Sheet key={drawer} kind={drawer} close={close} title={drawerTitle[drawer]} t={t}>
            {drawer === 'menu' && (
              <div className="menulist">
                <NavigationLinks {...{ t, current, activate }} menu />
                <button
                  onClick={() => {
                    close()
                    brand()
                  }}
                >
                  {t('For labels', 'Cho thương hiệu')}
                </button>
              </div>
            )}
            {drawer === 'fit' && <Measurements {...{ t, body, update, close }} />}
            {drawer === 'filters' && (
              <>
                <h3 id="filter-colors">{t('Color', 'Màu sắc')}</h3>
                <div className="chips toneFilters" role="group" aria-labelledby="filter-colors">
                  {Object.keys(colors).map((tone) => (
                    <button
                      key={tone}
                      className="chip"
                      data-color={tone}
                      aria-pressed={tones.includes(tone)}
                      onClick={() => toggleColor(tone)}
                    >
                      <ColorLabel t={t} tone={tone} />
                    </button>
                  ))}
                </div>
                <h3 id="filter-sizes">{t('Available in size', 'Cỡ còn hàng')}</h3>
                <div className="chips stockFilters" role="group" aria-labelledby="filter-sizes">
                  {sizes.map((value) => (
                    <button
                      key={value}
                      className="chip"
                      aria-pressed={inStock === value}
                      onClick={() => setInStock(inStock === value ? '' : value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
                <h3>{t('Occasion', 'Dịp')}</h3>
                <div className="chips">
                  {Object.entries(occasions).map(([k, v]) => (
                    <button
                      key={k}
                      className="chip"
                      aria-pressed={occ === k}
                      onClick={() => setOcc(occ === k ? '' : k)}
                    >
                      {t(...v)}
                    </button>
                  ))}
                </div>
                <h3>{t('Label', 'Thương hiệu')}</h3>
                <div className="chips">
                  {[...new Set(catalog.map((x) => x.brand))].map((k) => (
                    <button
                      key={k}
                      className="chip"
                      aria-pressed={label === k}
                      onClick={() => setLabel(label === k ? '' : k)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <label>
                  {t('Sort by', 'Sắp xếp')}
                  <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="edit">{t('Featured', 'Nổi bật')}</option>
                    <option value="low">{t('Price low to high', 'Giá tăng dần')}</option>
                    <option value="high">{t('Price high to low', 'Giá giảm dần')}</option>
                  </select>
                </label>
                <div className="foot flex filterActions">
                  <button className="secondary" onClick={reset}>
                    {t('Clear', 'Xóa lọc')}
                  </button>
                  <button className="primary grow" onClick={close} disabled={!products.length}>
                    <span aria-live="polite" aria-atomic="true">
                      {products.length
                        ? t(
                            'View ' +
                              products.length +
                              (products.length === 1 ? ' piece' : ' pieces'),
                            'Xem ' + products.length + ' món',
                          )
                        : t('No matches', 'Không có món phù hợp')}
                    </span>
                  </button>
                </div>
              </>
            )}
            {drawer === 'stars' && (
              <>
                {!stars.length && (
                  <p>
                    {t(
                      'Save products with the heart in Shop.',
                      'Nhấn tim trong Cửa hàng để lưu sản phẩm.',
                    )}
                  </p>
                )}
                {stars.map((k) => (
                  <button key={k} className="savedPiece" onClick={() => open('product/' + k)}>
                    <img src={byId[k].thumb} alt="" />
                    {name(byId[k])}
                  </button>
                ))}
                <button
                  className="secondary wide"
                  onClick={() => {
                    close()
                    studioActions.saved()
                  }}
                >
                  {t('Saved looks', 'Bộ đã lưu')} · {studioActions.savedCount}
                </button>
              </>
            )}
            {drawer === 'cart' && (
              <>
                {inStudio && (
                  <button
                    className="link wide"
                    onClick={() => {
                      close()
                      studioActions.bag()
                    }}
                  >
                    {t('Studio shopping list', 'Danh sách mua của Studio')} ·{' '}
                    {studioActions.purchaseCount}
                  </button>
                )}
                {count ? (
                  <>
                    <p>
                      {t(
                        'Only store items are in your bag. Your own clothes are free to pair.',
                        'Giỏ chỉ tính sản phẩm của cửa hàng. Đồ bạn mang vào phối không tính tiền.',
                      )}
                    </p>
                    {cart.map((x) => {
                      const it = byId[x.sku],
                        units = availableUnits(it, x.size),
                        warnings = outsideChart(it, body, x.size),
                        lineKey = JSON.stringify([it.id, x.size, body]),
                        requires =
                          warnings.length > 0 && !(approvedLines[lineKey] ?? lineKey === confirmed),
                        others = cart.filter((y) => y !== x),
                        adjust = (qty) => updateBag(cart.map((r) => (r === x ? { ...r, qty } : r)))
                      return (
                        <div className="bagRow" key={it.id + x.size}>
                          <button onClick={() => open('product/' + it.id)}>
                            <img src={it.thumb} alt={name(it)} />
                          </button>
                          <div>
                            <small>{it.brand}</small>
                            <b>
                              {name(it)} · {x.size}
                            </b>
                            <p>{money(x.qty * it.price)}</p>
                            <div className="bagQty">
                              <button
                                aria-label={t('Decrease quantity', 'Bớt một')}
                                disabled={x.qty === 1}
                                onClick={() => adjust(x.qty - 1)}
                              >
                                <Minus />
                              </button>
                              {x.qty}
                              <button
                                aria-label={t('Increase quantity', 'Thêm một')}
                                disabled={x.qty >= units}
                                onClick={() => adjust(x.qty + 1)}
                              >
                                <Plus />
                              </button>
                              <button
                                aria-label={t('Remove ', 'Xóa ') + name(it)}
                                onClick={() => updateBag(others)}
                              >
                                <Trash2 />
                              </button>
                            </div>
                            {x.qty > units ? (
                              <p role="alert" className="warning">
                                {units
                                  ? t(
                                      'Only ' + units + ' left. Reduce the quantity.',
                                      'Chỉ còn ' + units + ' món. Hãy giảm số lượng.',
                                    )
                                  : t(
                                      'Sold out. Choose another size.',
                                      'Đã hết hàng. Chọn cỡ khác.',
                                    )}
                              </p>
                            ) : null}
                            {!!warnings.length && (
                              <div className="bagCheck">
                                <b>
                                  {t('Check this size', 'Kiểm tra cỡ này')} · {x.size}
                                </b>
                                {warnings.map((w) => (
                                  <p key={w.k}>
                                    {t(...labels[w.k])} {w.value} cm · {x.size} {w.range.join('–')}{' '}
                                    cm
                                  </p>
                                ))}
                                <label className="consent">
                                  <input
                                    type="checkbox"
                                    checked={!requires}
                                    onChange={(e) =>
                                      setApprovedLines((old) => ({
                                        ...old,
                                        [lineKey]: e.target.checked,
                                      }))
                                    }
                                  />
                                  {t('Keep this size', 'Giữ cỡ này')}
                                </label>
                              </div>
                            )}
                            <label className="bagSize">
                              {t('Change size', 'Đổi cỡ')}
                              <select
                                value={x.size}
                                aria-label={
                                  t('Change size for ', 'Đổi cỡ ') + name(it) + ' · ' + x.size
                                }
                                onChange={(e) => {
                                  const next = e.target.value
                                  const updated = replaceVariant(
                                    cart,
                                    x,
                                    next,
                                    availableUnits(it, next),
                                  )
                                  if (updated === cart) return
                                  updateBag(updated)
                                  setSize(it.id, next)
                                  confirmSize('')
                                  setApprovedLines((old) => ({
                                    ...old,
                                    [lineKey]: false,
                                    [JSON.stringify([it.id, next, body])]: false,
                                  }))
                                }}
                              >
                                {it.chart.map((row) => {
                                  const into = others.find(
                                    (item) => item.sku === it.id && item.size === row.label,
                                  )
                                  const blocked =
                                    availableUnits(it, row.label) < x.qty + (into?.qty || 0)
                                  return (
                                    <option
                                      key={row.label}
                                      value={row.label}
                                      disabled={blocked && row.label !== x.size}
                                    >
                                      {row.label}
                                      {blocked
                                        ? t(' · stock limit', ' · thiếu hàng')
                                        : into
                                          ? t(' · merge', ' · gộp')
                                          : ''}
                                    </option>
                                  )
                                })}
                              </select>
                            </label>
                            {!requires && x.qty <= units && (
                              <a
                                className="link"
                                href={
                                  it.url +
                                  '?lang=' +
                                  (vi ? 'vi' : 'en') +
                                  '&from=shop&size=' +
                                  encodeURIComponent(x.size) +
                                  '&qty=' +
                                  x.qty
                                }
                                target="_blank"
                                rel="noreferrer"
                              >
                                {t('View at label', 'Xem tại hãng')} <ExternalLink />
                              </a>
                            )}
                          </div>
                        </div>
                      )
                    })}
                    <div className="bagTotal">
                      <b>{t('Total', 'Tổng cộng')}</b>
                      <b>{money(total)}</b>
                    </div>
                    <p className="muted">
                      {t(
                        'Demo stores only. No payment will be taken.',
                        'Cửa hàng mẫu, không nhận thanh toán.',
                      )}
                    </p>
                  </>
                ) : (
                  <div className="empty">
                    <ShoppingBag />
                    <h2>{t('Your bag is empty', 'Giỏ của bạn đang trống')}</h2>
                  </div>
                )}
                <button className="primary wide" onClick={() => open('shop')}>
                  {t('Continue shopping', 'Tiếp tục mua sắm')}
                </button>
              </>
            )}
            {drawer === 'render' && p && (
              <>
                {!busy && (
                  <div className="anchorItem">
                    <img src={p.thumb} alt={name(p)} />
                    <div>
                      <small>{p.brand}</small>
                      <b>
                        {name(p)}
                        {size ? ' · ' + size : ''}
                      </b>
                      <span>{money(p.price)}</span>
                    </div>
                  </div>
                )}
                <Try
                  {...trial}
                  cache={cache.current}
                  ids={[p.id]}
                  personal={pair}
                  shopping
                  addons={[]}
                  setAddons={() => {}}
                  reloadMode={load}
                  onFreePair={() => {
                    close()
                    if (!wardrobe) open('wardrobe/' + id)
                  }}
                  onFinish={reviewOnly ? close : finish}
                  reviewOnly={reviewOnly}
                  onBag={
                    !reviewOnly &&
                    size &&
                    !needsConfirmation &&
                    (cart.find((x) => x.sku === id && x.size === size)?.qty || 0) <
                      availableUnits(p, size)
                      ? add
                      : null
                  }
                  open={show}
                />
              </>
            )}
          </Sheet>
        )}
      </div>
    </>
  )
}
