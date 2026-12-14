'use client'
import { useEffect, useState, useRef } from 'react'
import { Camera, Check, Trash2, Download, Upload, LoaderCircle } from 'lucide-react'
import { labels, occasions, byId } from '../lib/catalog.mjs'
import { validProduct, dims, parseRange } from '../lib/validate.mjs'
import { rememberStep } from '../lib/receipts.mjs'
import { previewReport } from '../lib/choice.mjs'
import { extras, makeQueue, stepId, progressOf, prefix } from '../lib/layers.mjs'
import { outfitPlan } from '../lib/wardrobe.mjs'
import { trackedLayer, nextInput, resize, post, sequence } from '../lib/try.mjs'
import { ProductImg, Look, keyFor } from './ui'
export function errorText(t, code) {
  if (code === 'STALE_CONSENT')
    return t(
      'Images were unlinked in another tab. Review the current photo and give fresh consent before submitting.',
      'Liên kết ảnh đã bị gỡ ở thẻ khác. Hãy kiểm tra lại ảnh và đồng ý lại trước khi gửi.',
    )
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
  if (code === 'BILLING_UNKNOWN')
    return t(
      'Clothsy has not confirmed this step. Its original credit is still reserved.',
      'Clothsy chưa xác nhận bước này. Lượt ban đầu vẫn được giữ.',
    )
  if (code === 'REPLAY_UNAVAILABLE')
    return t(
      'This request needs support. Do not start another preview until its charge is confirmed.',
      'Yêu cầu cần hỗ trợ. Hãy chờ xác minh chi phí trước khi tạo ảnh mới.',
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
export function EraseNotice({ t, state, retry }) {
  if (!state) return null
  return (
    <div className="eraseNotice" role={state === 'error' ? 'alert' : 'status'}>
      <strong>
        {state === 'pending'
          ? t(
              'Cleared in this tab. Unlinking from Nếp…',
              'Đã xóa trong thẻ. Đang gỡ liên kết tại Nếp…',
            )
          : state === 'done'
            ? t(
                'Cleared in this tab and unlinked from Nếp.',
                'Đã xóa trong thẻ và gỡ liên kết tại Nếp.',
              )
            : t(
                'Cleared in this tab. Server unlinking is unconfirmed.',
                'Đã xóa trong thẻ. Chưa xác nhận gỡ liên kết trên máy chủ.',
              )}
      </strong>
      {state === 'error' && (
        <button className="link" onClick={retry}>
          {t('Retry unlinking', 'Thử gỡ lại')}
        </button>
      )}
      <span>
        {t(
          'Clothsy may retain uploads for 35 days and review copies for 90 days.',
          'Clothsy có thể giữ ảnh tải lên 35 ngày và bản kiểm tra 90 ngày.',
        )}
      </span>
    </div>
  )
}
export function Try({
  t,
  ids: clothes,
  personal = [],
  initialCount = null,
  shopping = false,
  reviewOnly = false,
  continuation = false,
  refundedStep = null,
  onFinish,
  onFreePair,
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
  deletion,
  retryErase,
  code,
  setCode,
}) {
  // Approval is scoped to this open set of pieces and this photo.
  const [grant, saveGrant] = useState(null)
  const consent = grant !== null && grant === (mode.generation || '')
  const setConsent = (value) => saveGrant(value ? mode.generation || '' : null)
  const [err, error] = useState(''),
    [step, setStep] = useState(null),
    [elapsed, time] = useState(0)
  const ref = useRef(null)
  const [review, setReview] = useState(null),
    [source, setSource] = useState('original')
  const [kind, setKind] = useState('scarf')
  const [releasing, releaseBusy] = useState(false)
  const [holdNote, reportHold] = useState('')
  async function releaseHolds() {
    if (releasing || busy) return
    releaseBusy(true)
    try {
      const res = await post(
        'release',
        null,
        { 'x-release-held': 'this-session' },
        AbortSignal.timeout(12000),
      )
      const body = await res.json()
      if (!res.ok || !body.released) throw Error()
      reportHold(t('Unstarted steps cancelled', 'Đã hủy bước chưa chạy') + ' · ' + body.places)
      await reloadMode()
    } catch {
      reportHold(t('Release not confirmed. Try again.', 'Chưa xác nhận hủy. Hãy thử lại.'))
    } finally {
      releaseBusy(false)
    }
  }
  const [stopping, setStopping] = useState(false)
  const [paused, setPaused] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const stop = useRef(false)
  const [checkEach, toggleCheck] = useState(false)
  const [keepReceipt, optIn] = useState(false)
  const [storageFailed, warnStorage] = useState(false)
  const [refund, allowRetry] = useState(
    refundedStep ? { entry: clothes[0], token: refundedStep } : null,
  )
  const [retryConfirmed, approveRetry] = useState(false)
  const [waitingForUser, waitForUser] = useState(false)
  const decision = useRef(null)
  function checkpoint() {
    return new Promise((resolve) => {
      waitForUser(true)
      const timeout = setTimeout(() => decision.current?.(false), 90000)
      decision.current = (answer) => {
        clearTimeout(timeout)
        decision.current = null
        waitForUser(false)
        resolve(answer)
      }
    })
  }
  const [previewCount, selectCount] = useState(initialCount)
  const fullQueue = makeQueue([...clothes.map((k) => byId[k]), ...personal], addons)
  const queue =
    previewCount === 'last'
      ? fullQueue.slice(-1)
      : previewCount
        ? fullQueue.slice(0, previewCount)
        : fullQueue
  const partial = queue.length < fullQueue.length
  function previewOnly(n) {
    selectCount(n)
    setConsent(false)
    setReview(null)
    setPaused(false)
    setStep(null)
    error('')
    document.querySelector('dialog .content')?.scrollTo(0, 0)
  }
  const ids = queue.map(stepId),
    items = queue.map((x) => (typeof x === 'string' ? byId[x] : x))
  const { completed, remaining: limit } = progressOf(queue, cache)
  const recovering = limit > 0 && pending.has(prefix(queue, completed.length + 1))
  const [acceptReplay, approveReplay] = useState(false)
  const reconcile = recovering && err === 'BILLING_UNKNOWN'
  const sessionFull = mode.sessionRemaining != null && mode.sessionRemaining < limit
  const short = sessionFull || (!code && mode.available < limit)
  const room = Math.max(0, Math.min(mode.sessionRemaining ?? 6, code ? 6 : mode.available))
  const fallback = completed.length + room
  const choosing = !busy && !recovering && limit > 0 && (short || !mode.live)
  const accessAvailable = mode.live && (mode.sessionRemaining ?? 6) >= limit
  const retry =
    refund && refund.entry === prefix(queue, completed.length + 1) && !recovering && limit > 0
  const canRun =
    !releasing &&
    (!reviewOnly || recovering) &&
    (!retry || retryConfirmed) &&
    deletion !== 'pending' &&
    photo &&
    !busy &&
    !preparing &&
    limit > 0 &&
    (recovering || (consent && mode.live && !short))
  const at = Math.min(review ?? completed.length - 1, completed.length - 1)
  const original = source === 'previous' && at > 0 ? completed[at - 1]?.src : photo?.src
  const result = limit === 0 ? completed.at(-1)?.src : null
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      ref.current?.abort()
      decision.current?.(false)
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
    if (!canRun || ref.current || (reconcile && !acceptReplay)) return
    const abort = new AbortController()
    ref.current = abort
    stop.current = false
    setStopping(false)
    setPaused(false)
    const chain = recovering ? null : { run: crypto.randomUUID(), count: limit, index: 0 }
    const plan = chain && personal.length ? outfitPlan(queue, limit, chain.run) : null
    let finished = false
    setBusy(true)
    setReview(null)
    error('')
    time(0)
    approveRetry(false)
    let start = Date.now(),
      clock = setInterval(() => time(Math.floor((Date.now() - start) / 1000)), 1000)
    try {
      if (reconcile) {
        approveReplay(false)
        const entry = prefix(queue, completed.length + 1)
        const position = pending.get(entry)
        if (!position || typeof position !== 'object') throw Error('REPLAY_UNAVAILABLE')
        const r = await post(
          'reconcile',
          null,
          {
            'x-chain': JSON.stringify(position),
            'x-consent': 'adult-rights-review90',
            'x-replay': 'same-request',
          },
          abort.signal,
        )
        const data = await r.json()
        if (!r.ok || !data.key) throw Error(data.code || 'BILLING_UNKNOWN')
        abort.signal.throwIfAborted()
        pending.set(entry, data.key)
      }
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
          const position = chain ? { ...chain, index: index - completed.length } : null
          if (position && keepReceipt) {
            const tail = queue.slice(index + 1)
            if (tail.length && tail.every((id) => typeof id === 'string' && byId[id]?.id === id))
              position.tail = tail
            if (!rememberStep(position)) warnStorage(true)
          }
          return trackedLayer(
            pending,
            key,
            file,
            item,
            access,
            signal,
            progress,
            plan ? { ...plan, step: index } : null,
            (path, body, headers, signal) =>
              post(
                path,
                body,
                path === 'start' && grant ? { ...headers, 'x-generation': grant } : headers,
                signal,
              ),
            undefined,
            position,
            retry && position?.index === 0 ? refund.token : null,
          ).catch((e) => {
            if (e.refundKey && !signal.aborted) {
              allowRetry({ entry: key, token: e.refundKey })
              setConsent(false)
            }
            throw e
          })
        },
        { prepare: nextInput, shouldStop: () => stop.current, review: checkEach ? checkpoint : null },
      )
      finished = !!output
      if (!output || runQueue.length < queue.length) setPaused(true)
    } catch (e) {
      if (e.message === 'STALE_CONSENT') setConsent(false)
      if (!abort.signal.aborted) error(e.message)
    } finally {
      ref.current = null
      if (chain && !finished)
        post('release', null, { 'x-chain': JSON.stringify(chain) })
          .catch(() => {})
          .finally(reloadMode)
      else reloadMode()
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
      allowRetry(null)
      approveRetry(false)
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
      {!busy && <EraseNotice t={t} state={deletion} retry={retryErase} />}
      {!busy && (
        <p className="previewDisclosure">
          {t(
            'AI previews show styling only. Changing size does not change the image. Check the sample chart for fit.',
            'Ảnh AI chỉ minh họa cách phối. Đổi cỡ không thay đổi ảnh. Xem bảng cỡ mẫu để đối chiếu số đo.',
          )}
        </p>
      )}
      {waitingForUser && (
        <div className="stepReview">
          <strong role="status">
            {t(
              'Review the image before another credit is used.',
              'Xem ảnh trước khi dùng thêm lượt.',
            )}
          </strong>
          <span>{t('Pauses after 90 seconds.', 'Tự dừng sau 90 giây.')}</span>
          <div className="flex">
            <button className="secondary" onClick={() => decision.current?.(false)}>
              {t('Stop here', 'Dừng tại đây')}
            </button>
            <button className="primary grow" onClick={() => decision.current?.(true)}>
              {t('Approve next step', 'Duyệt bước tiếp')}
            </button>
          </div>
        </div>
      )}
      {busy && !waitingForUser && (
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
      {storageFailed && (
        <p role="alert">
          {t(
            'Receipt storage unavailable. Keep this tab open.',
            'Không lưu được mã nhận ảnh. Hãy giữ thẻ này mở.',
          )}
        </p>
      )}
      {err && !retry && (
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
      {!busy && reconcile && (
        <div className="receipt">
          <label className="consent">
            <input
              type="checkbox"
              checked={acceptReplay}
              onChange={(e) => approveReplay(e.target.checked)}
            />
            {t(
              'I authorize retrying the same step with the same uploaded images and request ID. It can use the original reserved credit if the first submission never arrived.',
              'Tôi đồng ý gửi lại đúng bước, ảnh đã tải và mã yêu cầu cũ. Nếu yêu cầu đầu chưa đến nơi, bước này có thể dùng lượt đã giữ.',
            )}
          </label>
          <button
            className="primary wide reconcile"
            disabled={!canRun || !acceptReplay}
            onClick={run}
          >
            {t('Retry reserved step', 'Gửi lại bước đã giữ')}
          </button>
        </div>
      )}
      {!busy && recovering && !reconcile && err !== 'REPLAY_UNAVAILABLE' && (
        <div className="receipt">
          <p role="status">
            {t(
              'Check the previous request without starting a new try-on.',
              'Kiểm tra yêu cầu trước mà không tạo lượt thử mới.',
            )}
          </p>
          <button className="primary wide" disabled={!canRun} onClick={run}>
            <Download />
            {t('Retrieve result · 0 new credits', 'Lấy lại kết quả · 0 lượt mới')}
          </button>
        </div>
      )}
      {!busy && mode.unstarted > 0 && (
        <details className="releaseHolds">
          <summary>
            {t('Reserved steps in this browser', 'Bước đang giữ chỗ trên trình duyệt này')} ·{' '}
            {mode.unstarted}
          </summary>
          <p>
            {t(
              'Cancel unstarted steps across your Nếp tabs, including any active queue. Already submitted steps and charges stay unchanged.',
              'Hủy các bước chưa chạy trong mọi thẻ Nếp, kể cả hàng đợi đang mở. Ảnh đã gửi và chi phí đã ghi nhận vẫn giữ nguyên.',
            )}
          </p>
          <button
            type="button"
            disabled={releasing}
            className="secondary wide"
            onClick={releaseHolds}
          >
            {t('Cancel unstarted steps in all tabs', 'Hủy bước chưa chạy ở mọi thẻ')}
          </button>
        </details>
      )}
      {holdNote && <p role="status">{holdNote}</p>}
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
                  ' public credits remain. ' +
                  (room
                    ? 'Select a smaller preview or compare for free.'
                    : 'Compare for free without a photo.'),
                'Bộ này cần ' +
                  limit +
                  ' lượt. Còn ' +
                  mode.available +
                  ' lượt công khai. ' +
                  (room
                    ? 'Chọn ít món hơn hoặc so sánh miễn phí.'
                    : 'So sánh miễn phí mà không cần ảnh.'),
              )}
            </p>
          ) : null}
        </>
      )}
      {!busy &&
        !recovering &&
        !result &&
        short &&
        mode.live &&
        !shopping &&
        room > 0 &&
        fallback < queue.length && (
          <div className="previewChoice">
            <strong>{t('Within your allowance', 'Vừa số lượt còn lại')}</strong>
            <span>
              {items
                .slice(0, fallback)
                .map((x) => t(x.en, x.vi))
                .join(' + ')}
            </span>
            <button className="secondary wide" onClick={() => previewOnly(fallback)}>
              {t('Preview these only', 'Chỉ thử các món này')} · {room}{' '}
              {t(room === 1 ? 'credit' : 'credits', 'lượt')}
            </button>
          </div>
        )}
      {!busy &&
        !recovering &&
        short &&
        mode.live &&
        !shopping &&
        !partial &&
        room > 0 &&
        queue.length > 1 &&
        !addons.length && (
          <button className="secondary wide tryChange" onClick={() => previewOnly('last')}>
            {t('Try only ', 'Chỉ thử ') + t(items.at(-1).en, items.at(-1).vi).toLowerCase()} ·{' '}
            {cache[ids.at(-1)]?.file ? t('Ready', 'Đã có') : t('1 credit', '1 lượt')}
          </button>
        )}
      {!busy && !recovering && !result && shopping && onFreePair && (!mode.live || short) && (
        <button
          className={(room === 0 && mode.live ? 'primary' : 'secondary') + ' wide freePairRoute'}
          onClick={onFreePair}
        >
          {t('Pair for free without a portrait', 'Phối miễn phí không cần ảnh toàn thân')}
        </button>
      )}
      {choosing && !shopping && (
        <button
          className={(room === 0 && mode.live ? 'primary' : 'secondary') + ' wide'}
          onClick={() => open('compare')}
        >
          {t('Compare for free', 'So sánh miễn phí')}
        </button>
      )}
      {!busy && !result && !recovering && accessAvailable && (
        <details className="judgeAccess">
          <summary>{t('Judge access', 'Lượt giám khảo')}</summary>
          <input
            aria-label={t('Judge code', 'Mã giám khảo')}
            autoComplete="off"
            placeholder={t('Access code', 'Mã truy cập')}
            type="password"
            value={code}
            onChange={(e) => {
              setConsent(false)
              setCode(e.target.value.trim())
            }}
          />
        </details>
      )}
      {partial && !busy && (
        <p className="previewChoice">
          {t(
            previewCount === 'last'
              ? 'Only the selected garment changes. Wear your other layers in the photo.'
              : 'Previewing a subset. Your saved plan is unchanged.',
            previewCount === 'last'
              ? 'Chỉ thay món đã chọn. Hãy mặc sẵn các món khác trong ảnh.'
              : 'Bạn đang thử một phần của bộ. Kế hoạch phối đồ vẫn giữ nguyên.',
          )}
          <button className="link" onClick={() => previewOnly(null)}>
            {t('Show full queue', 'Xem đủ các món')}
          </button>
        </p>
      )}
      {viewed ? (
        <section className="layerReview">
          <small>
            {result && at === ids.length - 1
              ? partial
                ? t('Selected preview ready', 'Đã thử các món đã chọn')
                : t('Outfit ready', 'Đã thử xong cả bộ')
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
            <div className="qualityChecks">
              {[
                ['identity', 'Same person', 'Đúng người'],
                ['color', 'Garment color', 'Màu sản phẩm'],
                ['shape', 'Cut and silhouette', 'Phom dáng'],
                ...(at > 0 ? [['previous', 'Prior layers preserved', 'Giữ đúng các món trước']] : []),
              ].map(([field, en, vi]) => (
                <label key={field}>
                  {t(en, vi)}
                  <select
                    value={viewed.ratings?.[field] || ''}
                    onChange={(e) => {
                      viewed.ratings = { ...viewed.ratings, [field]: e.target.value }
                      refresh()
                    }}
                  >
                    <option value="">{t('Unrated', 'Chưa chấm')}</option>
                    <option value="pass">{t('Looks right', 'Đúng')}</option>
                    <option value="issue">{t('Visible issue', 'Có lỗi')}</option>
                  </select>
                </label>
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
              ? partial
                ? t('Download selected preview', 'Tải ảnh đã chọn')
                : t('Download outfit', 'Tải ảnh cả bộ')
              : t('Save this step', 'Tải ảnh bước này')}
          </a>
        </section>
      ) : continuation ? (
        <div className="guidance">
          <img src={photo.src} alt={t('Recovered preview', 'Ảnh đã lấy lại')} />
          <p>
            {t(
              'Use this recovered image as the starting point. Only the steps below will be submitted.',
              'Dùng ảnh đã lấy lại làm điểm bắt đầu. Chỉ gửi các bước bên dưới.',
            )}
          </p>
        </div>
      ) : choosing && !photo ? null : (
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
      {!busy && !shopping && !partial && !choosing && (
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
      {(!choosing || photo) && (
        <p className="muted">
          {t(
            'Photo and results stay in this tab until cleared or closed. Download any result to keep it. Clothsy uploads can remain for 35 days and review copies for 90 days. To request earlier removal, contact ',
            'Ảnh và kết quả nằm trong thẻ này đến khi xóa hoặc đóng. Tải về nếu muốn lưu. Clothsy giữ ảnh tải lên tối đa 35 ngày và bản kiểm tra 90 ngày. Để xóa sớm, liên hệ ',
          )}
          <a href="mailto:support@fabricvton.com">support@fabricvton.com</a>.
        </p>
      )}
      {!result && !recovering && !choosing && (
        <>
          {!busy && limit > 1 && (
            <button
              type="button"
              className="chip reviewEach"
              aria-pressed={checkEach}
              onClick={() => toggleCheck(!checkEach)}
            >
              {checkEach && <Check />}
              {t('Review each step before continuing', 'Duyệt ảnh sau từng bước')}
            </button>
          )}
          {!busy && (
            <div className="receiptOptions">
              <button
                type="button"
                className="chip keepReceipt"
                aria-pressed={keepReceipt}
                onClick={() => optIn(!keepReceipt)}
              >
                {keepReceipt && <Check />}
                {t('Recover after reload · 30 min', 'Lấy lại khi tải lại trang · 30 phút')}
              </button>
              <p className="muted">
                {t(
                  'Without a receipt, reloading loses access to submitted images. Save only step and catalogue codes for 30 minutes in this tab. No photos.',
                  'Nếu không lưu mã, tải lại trang sẽ mất quyền lấy ảnh đã gửi. Thẻ này chỉ giữ mã bước và mã sản phẩm trong 30 phút, không lưu ảnh.',
                )}
              </p>
            </div>
          )}
          {retry && !busy && (
            <label className="consent refundAction">
              <input
                type="checkbox"
                checked={retryConfirmed}
                onChange={(e) => approveRetry(e.target.checked)}
              />
              {t(
                'The previous step failed and its slot was released. I authorize a fresh attempt that may use a new credit.',
                'Bước trước thất bại và đã trả lại chỗ. Tôi đồng ý thử lại và có thể tốn một lượt mới.',
              )}
            </label>
          )}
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
          {!busy && (
            <>
              <p className="muted">
                {t(
                  checkEach
                    ? 'Approve each new image before the next submission.'
                    : 'One confirmation runs the remaining pieces in order. Keep this tab open.',
                  checkEach
                    ? 'Duyệt từng ảnh trước khi gửi bước tiếp theo.'
                    : 'Xác nhận một lần để thử lần lượt các món còn lại. Giữ thẻ này mở.',
                )}
              </p>
              <button className="primary wide" disabled={!canRun} onClick={run}>
                {preparing
                  ? t('Preparing…', 'Đang chuẩn bị…')
                  : err || completed.length
                    ? t('Continue outfit', 'Thử tiếp')
                    : ids.length === 1
                      ? t('Try this item', 'Thử món này')
                      : partial
                        ? t('Try selected pieces', 'Thử các món đã chọn')
                        : t('Try full outfit', 'Thử cả bộ')}{' '}
                · {limit} {t(limit === 1 ? 'credit' : 'credits', 'lượt')}
              </button>
            </>
          )}
        </>
      )}
      {choosing && !mode.live && (
        <button className="primary wide" disabled>
          {t('AI preview offline', 'Tạm ngưng thử AI')}
        </button>
      )}
      {reviewOnly && (
        <p role="status" className="warning">
          {t(
            'You can view this image. Resolve the dress code conflict in your wardrobe before buying.',
            'Bạn có thể xem ảnh này. Hãy xử lý xung đột trang phục trong tủ đồ trước khi mua.',
          )}
        </p>
      )}
      {result && shopping && onBag && !reviewOnly && (
        <button className="primary wide" onClick={onBag}>
          {t('Add to bag', 'Thêm vào giỏ')}
        </button>
      )}
      {result && (
        <button
          className={shopping && onBag ? 'link wide' : 'primary wide'}
          onClick={() => (shopping ? onFinish() : open('compare'))}
        >
          {continuation
            ? t('Done', 'Hoàn tất')
            : reviewOnly
              ? t('Back to wardrobe', 'Về tủ đồ')
              : shopping
                ? t('Return to product', 'Về sản phẩm')
                : t('Compare looks', 'So sánh')}
        </button>
      )}
      {photo && (
        <p className="muted">
          {t(
            'Deleting or replacing your photo unlinks pending results in every Nếp tab in this browser. Save finished images first.',
            'Xóa hoặc thay ảnh sẽ gỡ liên kết kết quả đang chờ ở mọi thẻ Nếp trên trình duyệt này. Hãy lưu ảnh đã xong trước.',
          )}
        </p>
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
            document.querySelector('dialog .content')?.scrollTo(0, 0)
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
