'use client'
import { useEffect, useState, useRef } from 'react'
import { Camera, Check, Trash2, Download, Upload, LoaderCircle } from 'lucide-react'
import { labels, occasions, byId } from '../lib/catalog.mjs'
import { validProduct, dims, parseRange } from '../lib/validate.mjs'
import { previewReport } from '../lib/choice.mjs'
import { resize, post, sequence } from '../lib/try.mjs'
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
  ids,
  photo,
  changePhoto,
  erase,
  cache,
  refresh,
  busy,
  setBusy,
  profile,
  mode,
  open,
  consent,
  setConsent,
  code,
  setCode,
}) {
  const [err, error] = useState(''),
    [step, setStep] = useState(null),
    [elapsed, time] = useState(0)
  const ref = useRef(null)
  const [review, setReview] = useState(null),
    [source, setSource] = useState('original')
  const completed = ids.map((_, i) => cache[keyFor(ids.slice(0, i + 1))]).filter(Boolean)
  const at = Math.min(review ?? completed.length - 1, completed.length - 1)
  const next = ids[completed.length]
  const original = source === 'previous' && at > 0 ? completed[at - 1]?.src : photo?.src
  const result = cache[keyFor(ids)]?.src,
    limit = ids.filter((_, i) => !cache[keyFor(ids.slice(0, i + 1))]).length
  useEffect(() => () => ref.current?.abort(), [])
  async function run() {
    if (!consent || !photo || busy || !mode.live || !next || ref.current) return
    const abort = new AbortController()
    ref.current = abort
    setBusy(true)
    error('')
    time(0)
    let start = Date.now(),
      clock = setInterval(() => time(Math.floor((Date.now() - start) / 1000)), 1000)
    try {
      await sequence(
        ids.slice(0, completed.length + 1),
        photo.file,
        cache,
        code,
        abort.signal,
        (s) => {
          setStep(s)
          refresh()
        },
      )
    } catch (e) {
      if (!abort.signal.aborted) error(e.message)
    } finally {
      ref.current = null
      setReview(null)
      clearInterval(clock)
      document.querySelector('dialog .content')?.scrollTo({ top: 0 })
      setBusy(false)
      refresh()
    }
  }
  async function select(e) {
    try {
      const f = await resize(e.target.files?.[0], true)
      changePhoto({ file: f, src: URL.createObjectURL(f) })
      error('')
      setStep(null)
    } catch (e) {
      error(e.message)
    }
  }
  const viewed = completed[at]
  return (
    <>
      {viewed ? (
        <section className="layerReview">
          <small>
            {t('Review each layer', 'Kiểm tra từng lớp')} · {at + 1}/{ids.length}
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
                {t(...labels[byId[ids[i]].category])}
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
              'Check the face, color and kept pieces. Real fit may differ. Each next step needs your approval.',
              'Kiểm tra khuôn mặt, màu và món cần giữ. Độ vừa thực tế có thể khác. Mỗi bước tiếp theo cần bạn đồng ý.',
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
          <a className="chip" href={viewed.src} download="nep-clothsy">
            <Download />
            {t('Save original', 'Lưu bản gốc')}
          </a>
          {!result && (
            <button className="link" disabled={busy} onClick={() => open('')}>
              {t('Stop here', 'Dừng tại đây')}
            </button>
          )}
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
              disabled={busy}
              accept="image/jpeg,image/png"
              onChange={select}
            />
          </label>
        </>
      )}
      <div className="progress" aria-busy={busy}>
        {ids.map((id, i) => {
          let c = cache[keyFor(ids.slice(0, i + 1))]
          return (
            <div className="flex" key={id}>
              <ProductImg p={byId[id]} t={t} />
              {t(byId[id].en, byId[id].vi)}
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
            </div>
          )
        })}
      </div>
      <p className="muted">
        {t(
          'Photo and results stay in this tab until cleared or closed. Download any result to keep it. Clothsy uploads can remain for 35 days and review copies for 90 days. To request earlier removal, contact ',
          'Ảnh và kết quả nằm trong thẻ này đến khi xóa hoặc đóng. Tải về nếu muốn lưu. Clothsy giữ ảnh tải lên tối đa 35 ngày và bản kiểm tra 90 ngày. Để xóa sớm, liên hệ ',
        )}
        <a href="mailto:support@fabricvton.com">support@fabricvton.com</a>.
      </p>
      {!result && (
        <>
          <label className="consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t(
              'I am an adult. This is my photo, I have the rights, and I agree to Clothsy processing it for this try-on and keeping review copies for 90 days.',
              'Tôi đã thành niên, có quyền dùng ảnh của mình và đồng ý để Clothsy xử lý ảnh thử đồ, lưu bản kiểm tra 90 ngày.',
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
          {!mode.live ? (
            <p className="warning">
              {t(
                'Live rendering is offline. Photo stays here.',
                'Tạm đóng thử trực tiếp. Ảnh chỉ nằm trên máy bạn.',
              )}
            </p>
          ) : !code && mode.available < limit ? (
            <p className="warning">{errorText(t, 'LIMIT')}</p>
          ) : null}
          <p className="muted">
            {limit}{' '}
            {t(
              'steps left. Each request adds only one piece.',
              'bước còn lại. Mỗi lần tạo chỉ thêm một món.',
            )}
          </p>
          <p role="status">
            {busy
              ? (step?.waiting ? t('Queued', 'Đang xếp hàng') : t('Rendering', 'Đang tạo ảnh')) +
                ' · ' +
                (1 + (step?.i || 0)) +
                '/' +
                ids.length +
                ' · ' +
                elapsed +
                's'
              : err
                ? errorText(t, err)
                : ''}
          </p>
          <button
            className="primary wide"
            disabled={busy || !photo || !consent || !mode.live || (!code && mode.available < limit)}
            onClick={run}
          >
            {completed.length ? t('Continue', 'Tiếp tục') : t('Generate preview', 'Tạo ảnh thử')} ·{' '}
            {t(...labels[byId[next].category])} · 1 credit
          </button>
          {busy && (
            <button className="link" onClick={() => ref.current?.abort()}>
              {t('Stop after current request', 'Dừng sau yêu cầu hiện tại')}
            </button>
          )}
        </>
      )}
      {result && (
        <button className="primary wide" onClick={() => open('compare')}>
          {t('Compare looks', 'So sánh')}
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
  async function picture(e) {
    save(null)
    try {
      let f = await resize(e.target.files[0], false)
      save(f)
      report('')
    } catch (err) {
      report(
        err.message === 'BACKGROUND'
          ? errorText(t, 'BACKGROUND')
          : t(
              'Use one sharp JPEG or PNG, ≤ 4 MB, shortest side ≥ 320 px.',
              'Ảnh JPEG hoặc PNG rõ nét, ≤ 4 MB, cạnh ngắn ≥ 320 px.',
            ),
      )
    }
  }
  async function submit(e) {
    e.preventDefault()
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
      report(
        t('Check these fields', 'Kiểm tra lại') + ' · ' + (errors.join(', ') || t('Photo', 'Ảnh')),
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
      <button disabled={busy} className="primary wide">
        {t('Submit for review', 'Gửi duyệt')}
      </button>
    </form>
  )
}
