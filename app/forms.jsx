'use client'
import { useEffect, useState, useRef } from 'react'
import { Camera, Check, Trash2, Download, Upload, LoaderCircle } from 'lucide-react'
import { labels, occasions, byId } from '../lib/catalog.mjs'
import { validProduct, dims, parseRange } from '../lib/validate.mjs'
import { previewReport } from '../lib/choice.mjs'
import { extras, makeQueue, stepId, progressOf, prefix } from '../lib/layers.mjs'
import { outfitPlan } from '../lib/wardrobe.mjs'
import { trackedLayer, nextInput, resize, post, sequence } from '../lib/try.mjs'
import { ProductImg, Look, keyFor } from './ui'
export function errorText(t, code) {
  if (['LIMIT', 'INSUFFICIENT_CREDITS'].includes(code))
    return t(
      'Live allowance used up. You can still build, size and compare outfits.',
      'Đã hết lượt thử. Bạn vẫn có thể phối, xem cỡ và so sánh.',
    )
  if (['PERSON_PHOTO_REJECTED', 'REJECTED', 'IMAGE_REJECTED'].includes(code))
    return t(
      'The preview could not be produced. Choose a clear photo of just one adult.',
      'Chưa thể tạo ảnh. Hãy chọn ảnh rõ chỉ có một người lớn.',
    )
  if (code === 'BACKGROUND')
    return t(
      'Use a light background with space around the item.',
      'Dùng nền sáng và chừa khoảng trống quanh món đồ.',
    )
  if (code === 'INVALID_IMAGE')
    return t(
      'Use a clear portrait JPEG or PNG up to 4 MB, at least 320 px wide.',
      'Cần ảnh dọc JPG hoặc PNG tối đa 4 MB, rộng từ 320 px.',
    )
  if (['RESULT_DOWNLOAD', 'NO_RESULT', 'NETWORK', 'UNAVAILABLE'].includes(code))
    return t(
      'Could not retrieve this step. Keep this tab open and retry to reuse finished layers.',
      'Chưa tải được bước này. Giữ thẻ đang mở và bấm thử lại để dùng tiếp các bước đã xong.',
    )
  if (code === 'SESSION')
    return t(
      'Allow cookies for this site and reopen the fitting room.',
      'Hãy cho phép cookie trên trang rồi mở lại phòng thử.',
    )
  if (code === 'INVALID_API_KEY')
    return t('Clothsy could not verify the server key.', 'Clothsy không xác thực được khóa máy chủ.')
  if (code === 'EXPIRED')
    return t(
      'The preview link expired. Choose another photo.',
      'Liên kết ảnh đã hết hạn. Hãy chọn ảnh khác.',
    )
  if (code === 'INVALID_PLAN')
    return t(
      'This combination has changed. Reopen the selected pairing and confirm the new count.',
      'Bộ đồ đã thay đổi. Mở lại bộ đã chọn để xác nhận số lượt mới.',
    )
  if (code === 'INVALID_ACCESSORY')
    return t(
      'Select one accessory on a plain light background, JPEG or PNG up to 4 MB.',
      'Chọn ảnh một phụ kiện trên nền sáng trơn, JPEG hoặc PNG tối đa 4 MB.',
    )
  if (code === 'GARMENT_REJECTED')
    return t('Change this item and try again.', 'Đổi món này rồi thử lại.')
  if (code === 'BAD_CODE')
    return t(
      'Check the private access code or leave it blank for public access.',
      'Kiểm tra mã riêng hoặc để trống nếu dùng lượt công khai.',
    )
  if (code === 'TIMEOUT')
    return t(
      'Still processing. Retry this same outfit to check status.',
      'Ảnh đang được xử lý. Thử lại cùng bộ để kiểm tra.',
    )
  return t(
    'Connection interrupted or preview unavailable. Retry the same look.',
    'Mất kết nối hoặc chưa thể thử. Hãy thử lại cùng bộ.',
  )
}
export function Try({
  t,
  ids: clothes,
  personal = [],
  shopping = false,
  onFinish,
  onBag,
  addons,
  setAddons,
  reloadMode,
  photo,
  changePhoto,
  erase,
  cache,
  refresh,
  busy,
  setBusy,
  mode,
  open,
  pending,
  code,
  setCode,
}) {
  // Approval is scoped to this open set of pieces and this photo.
  const [consent, setConsent] = useState(false)
  const [err, error] = useState(''),
    [step, setStep] = useState(null),
    [elapsed, time] = useState(0)
  const ref = useRef(null)
  const [review, setReview] = useState(null),
    [source, setSource] = useState('original')
  const [kind, setKind] = useState('scarf')
  const [stopping, setStopping] = useState(false)
  const [paused, setPaused] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const stop = useRef(false)
  const queue = makeQueue([...clothes.map((k) => byId[k]), ...personal], addons)
  const ids = queue.map(stepId),
    items = queue.map((x) => (typeof x === 'string' ? byId[x] : x))
  const { completed, remaining: limit } = progressOf(queue, cache)
  const recovering = limit > 0 && pending.has(prefix(queue, completed.length + 1))
  const sessionFull = mode.sessionRemaining != null && mode.sessionRemaining < limit
  const short = sessionFull || (!code && mode.available < limit)
  const canRun =
    photo && !busy && !preparing && limit > 0 && (recovering || (consent && mode.live && !short))
  const at = Math.min(review ?? completed.length - 1, completed.length - 1)
  const original = source === 'previous' && at > 0 ? completed[at - 1]?.src : photo?.src
  const result = limit === 0 ? completed.at(-1)?.src : null
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      ref.current?.abort()
    }
  }, [])
  async function addAccessory(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || busy || preparing) return
    setPreparing(true)
    try {
      const asset = await resize(file, false)
      const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await asset.arrayBuffer()))
      const id = kind + '_' + Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
      if (!active.current) return
      if (addons.some((a) => a.id === id)) {
        error('DUPLICATE')
        return
      }
      setAddons([
        ...addons,
        {
          ...extras[kind],
          kind,
          file: asset,
          id,
          category: 'accessory',
          thumb: URL.createObjectURL(asset),
        },
      ])
      setReview(null)
      setConsent(false)
      error('')
    } catch {
      error('INVALID_ACCESSORY')
    } finally {
      setPreparing(false)
    }
  }
  function removeAccessory(x) {
    if (busy) return
    URL.revokeObjectURL(x.thumb)
    for (const [k, row] of Object.entries(cache)) {
      if (k.split('-').includes(x.id)) {
        URL.revokeObjectURL(row.src)
        delete cache[k]
      }
    }
    for (const key of pending.keys()) if (key.split('-').includes(x.id)) pending.delete(key)
    setAddons(addons.filter((a) => a.id !== x.id))
    setReview(null)
    error('')
    setConsent(false)
  }
  async function run() {
    if (!canRun || ref.current) return
    const abort = new AbortController()
    ref.current = abort
    stop.current = false
    setStopping(false)
    setPaused(false)
    const plan = !recovering && personal.length ? outfitPlan(queue, limit, crypto.randomUUID()) : null
    setBusy(true)
    setReview(null)
    error('')
    time(0)
    let start = Date.now(),
      clock = setInterval(() => time(Math.floor((Date.now() - start) / 1000)), 1000)
    try {
      // A recovery action stops at the accepted job. Continuing new pieces requires confirmation.
      const runQueue = recovering ? queue.slice(0, completed.length + 1) : queue
      const output = await sequence(
        runQueue,
        photo.file,
        cache,
        code,
        abort.signal,
        (s) => {
          setStep(s)
          if (s.done && !s.reused) {
            setReview(null)
            refresh()
            document.querySelector('dialog .content')?.scrollTo({ top: 0 })
          }
        },
        (file, item, access, signal, progress) => {
          const index = queue.indexOf(item)
          const key = prefix(queue, index + 1)
          if (recovering && !pending.has(key)) throw Error('EXPIRED')
          return trackedLayer(
            pending,
            key,
            file,
            item,
            access,
            signal,
            progress,
            plan ? { ...plan, step: index } : null,
          )
        },
        { prepare: nextInput, shouldStop: () => stop.current },
      )
      if (!output || runQueue.length < queue.length) setPaused(true)
    } catch (e) {
      if (!abort.signal.aborted) error(e.message)
    } finally {
      ref.current = null
      reloadMode()
      clearInterval(clock)
      setReview(null)
      setBusy(false)
      setStopping(false)
      refresh()
      if (active.current) document.querySelector('dialog .content')?.scrollTo({ top: 0 })
    }
  }
  async function select(e) {
    if (!e.target.files?.[0] || preparing || busy) return
    setPreparing(true)
    setConsent(false)
    try {
      const f = await resize(e.target.files?.[0], true)
      if (!active.current) return
      changePhoto({ file: f, src: URL.createObjectURL(f) })
      error('')
      setStep(null)
    } catch (e) {
      error(e.message)
    } finally {
      setPreparing(false)
      e.target.value = ''
    }
  }
  const viewed = completed[at]
  return (
    <>
      {busy && (
        <div className="activeQueue" role="status">
          <span>
            <LoaderCircle className="spin" />{' '}
            {stopping
              ? t('Finishing this step', 'Đang hoàn tất bước này')
              : step?.waiting
                ? t('Queued', 'Chờ đến lượt')
                : t('Trying on', 'Đang thử')}{' '}
            · {Math.min((step?.i ?? 0) + 1, ids.length)}/{ids.length} · {elapsed}s
          </span>
          <progress max={ids.length} value={completed.length} />
          <button
            className="link"
            disabled={stopping}
            onClick={() => {
              stop.current = true
              setStopping(true)
            }}
          >
            {t('Stop after this piece', 'Dừng sau món này')}
          </button>
        </div>
      )}
      {err && (
        <p className="warning" role="alert">
          {err === 'DUPLICATE'
            ? t('This piece is already in your queue.', 'Món này đã có trong danh sách.')
            : errorText(t, err)}
        </p>
      )}
      {paused && (
        <p role="status">
          {t(
            'Paused. Completed photos are ready to download.',
            'Đã dừng. Bạn có thể tải các ảnh đã xong.',
          )}
        </p>
      )}
      {!busy && recovering && (
        <div className="receipt">
          <p role="status">
            {t(
              'This step was already submitted. Retrieve it without starting a new try-on.',
              'Bước này đã được gửi. Bạn có thể lấy lại ảnh mà không tạo lượt thử mới.',
            )}
          </p>
          <button className="primary wide" disabled={!canRun} onClick={run}>
            <Download />
            {t('Retrieve result · 0 new credits', 'Lấy lại kết quả · 0 lượt mới')}
          </button>
        </div>
      )}
      {!busy && !recovering && !result && (
        <>
          {!mode.live ? (
            <p className="warning">
              {t(
                'Live rendering is offline. Photo stays here.',
                'Tạm đóng thử trực tiếp. Ảnh chỉ nằm trên máy bạn.',
              )}
            </p>
          ) : sessionFull ? (
            <p role="status" className="warning">
              {t(
                'This outfit needs ' +
                  limit +
                  ' new steps. Your session has ' +
                  mode.sessionRemaining +
                  ' left. Choose fewer pieces or keep comparing for free.',
                'Bộ này cần thêm ' +
                  limit +
                  ' lượt. Phiên của bạn còn ' +
                  mode.sessionRemaining +
                  ' lượt. Hãy chọn ít món hơn hoặc so sánh miễn phí.',
              )}
            </p>
          ) : !code && mode.available < limit ? (
            <p role="status" className="warning">
              {t(
                'This preview needs ' +
                  limit +
                  ' credits. ' +
                  mode.available +
                  ' public credits remain. Choose fewer pieces or enter a judge code.',
                'Bộ này cần ' +
                  limit +
                  ' lượt. Còn ' +
                  mode.available +
                  ' lượt công khai. Hãy chọn ít món hơn hoặc nhập mã giám khảo.',
              )}
            </p>
          ) : null}
        </>
      )}
      {viewed ? (
        <section className="layerReview">
          <small>
            {result && at === ids.length - 1
              ? t('Outfit ready', 'Đã thử xong cả bộ')
              : t('AI preview', 'Ảnh thử AI')}{' '}
            · {at + 1}/{ids.length}
          </small>
          <div className="grid2 photos">
            <figure>
              <img
                src={original}
                alt={
                  source === 'previous' && at > 0
                    ? t('Previous AI preview', 'Ảnh AI trước')
                    : t('Original', 'Ảnh gốc')
                }
              />
              <figcaption>
                {source === 'previous' && at > 0
                  ? t('Previous · AI', 'Lớp trước · AI')
                  : t('Original', 'Ảnh gốc')}
              </figcaption>
            </figure>
            <figure>
              <img
                src={viewed.src}
                className="portrait"
                alt={t('AI-generated try-on', 'Ảnh thử tạo bằng AI')}
              />
              <figcaption>
                {t('AI preview', 'Ảnh AI')} · {(viewed.ms / 1000).toFixed(1)}s
              </figcaption>
            </figure>
          </div>
          <div className="chips">
            {completed.map((r, i) => (
              <button className="chip" key={i} onClick={() => setReview(i)} aria-pressed={at === i}>
                {items[i].category === 'accessory'
                  ? t(items[i].en, items[i].vi)
                  : t(...labels[items[i].category])}
              </button>
            ))}
          </div>
          {at > 0 && (
            <button
              className="link"
              aria-pressed={source === 'previous'}
              onClick={() => setSource(source === 'previous' ? 'original' : 'previous')}
            >
              {source === 'previous'
                ? t('Compare with original', 'So với ảnh gốc')
                : t('Compare with previous layer', 'So với lớp trước')}
            </button>
          )}
          <p>
            {t(
              'Check the face, color and previous pieces. Real fit may differ.',
              'Kiểm tra khuôn mặt, màu và món cần giữ. Độ vừa thực tế có thể khác.',
            )}
          </p>
          <details>
            <summary>{t('Review quality and timing', 'Đánh giá ảnh và thời gian')}</summary>
            <p>
              {t(
                'Do the face, color and previous pieces still look right? Your answer stays on this device.',
                'Khuôn mặt, màu sắc và đồ đã mặc còn đúng không? Đánh giá chỉ lưu tại máy.',
              )}
            </p>
            <div className="chips">
              {['acceptable', 'problem'].map((k) => (
                <button
                  key={k}
                  className="chip"
                  aria-pressed={viewed.assessment === k}
                  onClick={() => {
                    viewed.assessment = k
                    refresh()
                  }}
                >
                  {k === 'acceptable' ? t('Looks right', 'Phù hợp') : t('Issue visible', 'Có lỗi')}
                </button>
              ))}
            </div>
            <a
              className="link"
              download="nep-preview.json"
              href={
                'data:application/json;charset=utf-8,' +
                encodeURIComponent(JSON.stringify(previewReport(ids, cache), null, 2))
              }
            >
              {t('Export timings without images', 'Tải thời gian, không kèm ảnh')}
            </a>
          </details>
          <a
            className="chip"
            href={viewed.src}
            download={'nep-clothsy-' + (at + 1) + '.' + (viewed.file.type.split('/')[1] || 'jpg')}
          >
            <Download />
            {result && at === ids.length - 1
              ? t('Download outfit', 'Tải ảnh cả bộ')
              : t('Save this step', 'Tải ảnh bước này')}
          </a>
        </section>
      ) : (
        <>
          <div className="guidance">
            {photo ? (
              <img src={photo.src} alt={t('Selected image', 'Ảnh đã chọn')} />
            ) : (
              <svg
                viewBox="0 0 100 200"
                aria-label={t('Stand straight, arms apart', 'Đứng thẳng, tay thả lỏng')}
                role="img"
              >
                <rect width="100" height="200" rx="8" fill="#f1ede5" />
                <g fill="#bc8562">
                  <circle cx="50" cy="26" r="12" />
                  <path d="M46 35h8v11h-8zm-19 22 9 3-13 44-7-1zm46 0-9 3 13 44 7-1z" />
                </g>
                <path d="M41 22q4-10 19 3 1-12-10-12-14 0-11 16Z" fill="#35201b" />
                <path d="M41 41q8 10 18 0l12 4 6 18-11 3-2-5v32H36V61l-2 5-11-3 6-18Z" fill="#fff" />
                <path d="M35 91h30l-1 85 5 6H54l-4-74-4 74H31l5-6z" fill="#4d4140" />
              </svg>
            )}
            <div>
              <h3>{t('One full-length photo', 'Một ảnh toàn thân')}</h3>
              <p>
                {t(
                  'Face the camera, feet visible, arms by your sides. Choose even light and a plain background.',
                  'Nhìn thẳng, đủ từ đầu tới chân, thả tay hai bên. Chọn nơi sáng đều và nền trơn.',
                )}
              </p>
              <p>
                {t(
                  'A plain fitted tee and slim pants work best. Avoid collars, buttons, jackets and loose layers.',
                  'Mặc áo thun trơn và quần ôm. Tránh cổ bẻ, khuy, áo khoác và đồ rộng.',
                )}
              </p>
            </div>
          </div>
          <label className="upload">
            <Camera />
            {photo ? t('Change photo', 'Đổi ảnh') : t('Choose photo', 'Chọn ảnh')} · JPG / PNG ≤ 4 MB
            <input
              type="file"
              aria-label={t('Choose photo', 'Chọn ảnh')}
              disabled={busy || preparing}
              accept="image/jpeg,image/png"
              onChange={select}
            />
          </label>
        </>
      )}
      <h3>
        {t('Try-on order', 'Thứ tự thử')} · {ids.length}
      </h3>
      <div className="progress" aria-busy={busy}>
        {ids.map((id, i) => {
          let c = cache[keyFor(ids.slice(0, i + 1))]
          return (
            <div className="flex" key={id}>
              <ProductImg p={items[i]} t={t} />
              {t(items[i].en, items[i].vi)}
              <span className="push">
                {c ? (
                  <>
                    {(c.ms / 1000).toFixed(1)}s <Check />
                  </>
                ) : step?.i === i && busy ? (
                  <LoaderCircle className="spin" />
                ) : (
                  i + 1
                )}
              </span>
              {items[i].kind && !items[i].personal && !busy && (
                <button
                  className="ico"
                  aria-label={t('Remove ', 'Bỏ ') + t(items[i].en, items[i].vi)}
                  onClick={() => removeAccessory(items[i])}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          )
        })}
      </div>
      {!busy && !shopping && (
        <details className="accessories">
          <summary>{t('Add an accessory · Experimental', 'Thêm phụ kiện · Thử nghiệm')}</summary>
          <p>
            {t(
              'One item per photo, front view on white, no people. Support varies by item. Each successful accessory costs one extra credit.',
              'Mỗi ảnh một món trên nền trắng, chụp chính diện, không có người. Khả năng hỗ trợ tùy món. Mỗi phụ kiện tạo thành công tốn thêm một lượt.',
            )}
          </p>
          <label>
            {t('Accessory', 'Phụ kiện')}
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(extras).map(([k, v]) => (
                <option key={k} value={k}>
                  {t(v.en, v.vi)}
                </option>
              ))}
            </select>
          </label>
          <label className="upload">
            <Upload />
            {t('Choose item photo', 'Chọn ảnh phụ kiện')}
            <input
              aria-label={t('Accessory photo', 'Ảnh phụ kiện')}
              type="file"
              accept="image/jpeg,image/png"
              disabled={preparing}
              onChange={addAccessory}
            />
          </label>
        </details>
      )}
      <p className="muted">
        {t(
          'Photo and results stay in this tab until cleared or closed. Download any result to keep it. Clothsy uploads can remain for 35 days and review copies for 90 days. To request earlier removal, contact ',
          'Ảnh và kết quả nằm trong thẻ này đến khi xóa hoặc đóng. Tải về nếu muốn lưu. Clothsy giữ ảnh tải lên tối đa 35 ngày và bản kiểm tra 90 ngày. Để xóa sớm, liên hệ ',
        )}
        <a href="mailto:support@fabricvton.com">support@fabricvton.com</a>.
      </p>
      {!result && !recovering && (
        <>
          <label className="consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t(
              'I am an adult and have rights to these photos. I agree to Clothsy processing my photo and all listed pieces in sequence, and retaining review copies for 90 days.',
              'Tôi đã thành niên và có quyền sử dụng các ảnh này. Tôi đồng ý để Clothsy thử lần lượt mọi món trong danh sách trên ảnh của mình và giữ bản kiểm tra 90 ngày.',
            )}
          </label>
          <details>
            <summary>{t('Judge access', 'Lượt giám khảo')}</summary>
            <input
              aria-label={t('Judge code', 'Mã giám khảo')}
              autoComplete="off"
              placeholder={t('Access code', 'Mã truy cập')}
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
            />
          </details>
          {!busy && (
            <>
              <p className="muted">
                {t(
                  'One confirmation runs the remaining pieces in order. Keep this tab open.',
                  'Xác nhận một lần để thử lần lượt các món còn lại. Giữ thẻ này mở.',
                )}
              </p>
              <button className="primary wide" disabled={!canRun} onClick={run}>
                {preparing
                  ? t('Preparing…', 'Đang chuẩn bị…')
                  : err || completed.length
                    ? t('Continue outfit', 'Thử tiếp')
                    : ids.length === 1
                      ? t('Try this item', 'Thử món này')
                      : t('Try full outfit', 'Thử cả bộ')}{' '}
                · {limit} {t(limit === 1 ? 'credit' : 'credits', 'lượt')}
              </button>
            </>
          )}
        </>
      )}
      {result && shopping && onBag && (
        <button className="primary wide" onClick={onBag}>
          {t('Add to bag', 'Thêm vào giỏ')}
        </button>
      )}
      {result && (
        <button
          className={shopping && onBag ? 'link wide' : 'primary wide'}
          onClick={() => (shopping ? onFinish() : open('compare'))}
        >
          {shopping ? t('Return to product', 'Về sản phẩm') : t('Compare looks', 'So sánh')}
        </button>
      )}
      {photo && (
        <button
          disabled={busy}
          className="link danger"
          onClick={() => {
            setStep(null)
            setReview(null)
            setSource('original')
            setConsent(false)
            setPaused(false)
            error('')
            erase()
          }}
        >
          <Trash2 />
          {t('Delete photo & results', 'Xóa ảnh và kết quả')}
        </button>
      )}
    </>
  )
}
export function Brand({ t }) {
  const [category, set] = useState('top'),
    [img, save] = useState(null),
    [msg, report] = useState(''),
    [busy, working] = useState(false),
    [id, done] = useState('')
  const selection = useRef(0)
  const [preparing, prepare] = useState(false)
  async function picture(e) {
    const version = ++selection.current
    save(null)
    prepare(true)
    try {
      const f = await resize(e.target.files[0], false)
      if (version !== selection.current) return
      save(f)
      report('')
    } catch (err) {
      if (version !== selection.current) return
      report(
        err.message === 'BACKGROUND'
          ? errorText(t, 'BACKGROUND')
          : t(
              'Use one sharp JPEG or PNG, ≤ 4 MB, shortest side ≥ 320 px.',
              'Ảnh JPEG hoặc PNG rõ nét, ≤ 4 MB, cạnh ngắn ≥ 320 px.',
            ),
      )
    } finally {
      if (version === selection.current) prepare(false)
    }
  }
  async function submit(e) {
    e.preventDefault()
    if (preparing || busy) return
    let fd = new FormData(e.target),
      raw = Object.fromEntries(fd)
    let p = {
      ...raw,
      id: raw.id.trim().toLowerCase(),
      category,
      unit: 'cm',
      price: +raw.price,
      formality: +raw.formality,
      image: 'primary.jpg',
      secondary: [],
      tags: raw.tags.split(',').map((s) => s.trim()),
      occasions: fd.getAll('occasions'),
      seasons: fd.getAll('seasons'),
      chart: [],
    }
    for (let line of raw.chart.trim().split('\n')) {
      let [label, a, b, c, extra] = line.trim().split(/\s+/),
        [k, l] = dims(category)
      if (!parseRange(a) || !parseRange(b) || !Number(c) || extra) {
        report(
          t(
            'Each row needs a size, two cm ranges and a length. A single waist number is incomplete.',
            'Mỗi dòng cần cỡ, hai khoảng cm và chiều dài. Vòng eo đơn lẻ chưa đủ.',
          ),
        )
        return
      }
      p.chart.push({ label, [k]: parseRange(a), [l]: parseRange(b), length: +c })
    }
    let errors = validProduct(p)
    if (errors.length || !img) {
      const fields = {
        occasions: t('Occasion', 'Dịp'),
        seasons: t('Weather', 'Thời tiết'),
        tags: t('Style tags', 'Phong cách'),
        title: t('English title (at least 5 words)', 'Tên tiếng Anh (ít nhất 5 từ)'),
        id: t('SKU', 'Mã sản phẩm'),
        'length/size': t('Size and length', 'Cỡ và chiều dài'),
        url: t('HTTPS purchase link', 'Liên kết mua HTTPS'),
        brand: t('Label', 'Hãng'),
        material: t('Fabric', 'Chất liệu'),
        color: t('Color', 'Màu'),
        price: t('Price', 'Giá'),
        en: t('English name', 'Tên tiếng Anh'),
        vi: t('Vietnamese name', 'Tên tiếng Việt'),
        chart: t('Size chart', 'Bảng cỡ'),
      }
      if (!img) errors.push('image')
      fields.image = t('Photo', 'Ảnh')
      report(
        t('Check these fields', 'Kiểm tra lại') +
          ' · ' +
          errors.map((key) => fields[key] || (labels[key] ? t(...labels[key]) : key)).join(', '),
      )
      return
    }
    const data = new FormData()
    data.append('product', JSON.stringify(p))
    data.append('image', img, 'primary.jpg')
    data.append('confirmed', 'yes')
    working(true)
    try {
      let r = await post('brand', data)
      if (r.status === 429) {
        report(
          t(
            'Review queue full. Keep this form open and try again later.',
            'Danh sách duyệt đã đầy. Giữ biểu mẫu này và thử lại sau.',
          ),
        )
        return
      }
      if (!r.ok) throw Error()
      done((await r.json()).id)
    } catch {
      report(
        t(
          'Could not submit. Keep this form open and try again.',
          'Chưa thể gửi. Hãy giữ biểu mẫu và thử lại.',
        ),
      )
    } finally {
      working(false)
    }
  }
  if (id)
    return (
      <p role="status">
        {t('Received for manual review. Reference', 'Đã nhận để duyệt. Mã')} · {id}
      </p>
    )
  return (
    <form onSubmit={submit} className="brandform">
      <p>
        {t(
          'Submit a product for manual review. Only submit items and images you have the right to use.',
          'Gửi sản phẩm để duyệt. Chỉ gửi sản phẩm và ảnh bạn có quyền sử dụng.',
        )}
      </p>
      <div className="grid2">
        {[
          ['brand', 'Label', 'Hãng'],
          ['id', 'SKU (a–z, 0–9, -)', 'Mã (a–z, 0–9, -)'],
          ['en', 'English name', 'Tên tiếng Anh'],
          ['vi', 'Vietnamese name', 'Tên tiếng Việt'],
          ['material', 'Fabric', 'Chất liệu'],
          ['color', 'Color', 'Màu'],
          ['hex', 'Swatch', 'Màu mẫu', 'color'],
          ['price', 'Price in ₫', 'Giá ₫', 'number'],
        ].map(([k, a, b, type]) => (
          <label key={k}>
            {t(a, b)}
            <input required name={k} maxLength={60} type={type || 'text'} />
          </label>
        ))}
        <label>
          {t('Category', 'Loại')}
          <select value={category} onChange={(e) => set(e.target.value)}>
            {['top', 'bottom', 'outer'].map((k) => (
              <option key={k} value={k}>
                {t(...labels[k])}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Fit', 'Dáng')}
          <select name="fit">
            {['slim', 'regular', 'relaxed'].map((k) => (
              <option key={k} value={k}>
                {t(...labels[k])}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Formality', 'Trang trọng')}
          <select name="formality">
            {[1, 2, 3].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Style tags', 'Phong cách')}
          <input required name="tags" placeholder="minimal, tailored" />
        </label>
      </div>
      <label>
        {t(
          'English try-on title · type, neckline, sleeves, how worn',
          'Tên tiếng Anh · loại, cổ, tay, cách mặc',
        )}
        <input
          required
          maxLength={120}
          name="title"
          placeholder="Navy long-sleeve crew neck cotton pullover"
        />
      </label>
      <label>
        {t('Purchase URL', 'Liên kết mua')}
        <input required name="url" type="url" placeholder="https://…" />
      </label>
      {[
        ['occasions', occasions],
        ['seasons', { hot: labels.hot, cool: labels.cool }],
      ].map(([n, opts]) => (
        <div className="chips" key={n}>
          {Object.entries(opts).map(([k, x]) => (
            <label className="consent" key={k}>
              <input type="checkbox" name={n} value={k} />
              {t(...x)}
            </label>
          ))}
        </div>
      ))}
      <label>
        {t('Body chart · size', 'Bảng cơ thể · cỡ')} /{' '}
        {dims(category)
          .map((k) => t(...labels[k]))
          .join(' / ')}{' '}
        / {t('length', 'dài')} (cm)
        <textarea
          name="chart"
          rows={3}
          required
          placeholder={category === 'bottom' ? 'S 62-69 86-93 91' : 'S 80-87 62-69 52'}
        />
      </label>
      <p>
        {t(
          'Front view, one whole garment on a plain light background. Flat lay, no people, even light. JPEG or PNG ≤ 4 MB.',
          'Mặt trước, một món nguyên vẹn trên nền sáng trơn. Trải phẳng, không người, sáng đều. JPEG hoặc PNG ≤ 4 MB.',
        )}
      </p>
      <input
        aria-label={t('Primary garment photo', 'Ảnh chính của sản phẩm')}
        type="file"
        accept="image/jpeg,image/png"
        onChange={picture}
        disabled={busy}
        required
      />
      <label className="consent">
        <input type="checkbox" required />
        {t(
          'I confirm image rights, front view, no people, accurate colors and cm ranges.',
          'Tôi xác nhận quyền ảnh, mặt trước, không người, đúng màu và khoảng cm.',
        )}
      </label>
      <p className="warning" role="alert">
        {msg}
      </p>
      <button disabled={busy || preparing} className="primary wide">
        {preparing
          ? t('Checking photo…', 'Đang kiểm tra ảnh…')
          : busy
            ? t('Submitting…', 'Đang gửi…')
            : t('Submit for review', 'Gửi duyệt')}
      </button>
    </form>
  )
}
