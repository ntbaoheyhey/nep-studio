'use client'
import { useState, useEffect, useRef } from 'react'
import { readReceipts, forgetReceipts, validReceipts } from '../lib/receipts.mjs'
import { runLayer, post, nextInput } from '../lib/try.mjs'
import { Sheet } from './ui'
import { errorText } from './try-feedback'
import { Try } from './deferred'

// Mounted once. A reload never sends a request or replays the unstarted suffix.
export function ReceiptRecovery({ t, erase, reloadMode, mode }) {
  const [rows, setRows] = useState([])
  const [at, choose] = useState(0)
  const [working, loading] = useState(false)
  const [issue, fail] = useState('')
  const [accepted, approve] = useState(false)
  const [image, show] = useState(null)
  const [next, continueWith] = useState(null)
  const [code, setCode] = useState('')
  const cache = useRef({}),
    pending = useRef(new Map())
  const [, setTick] = useState(0)
  const refresh = () => setTick((n) => n + 1)
  function clearLocal() {
    for (const item of Object.values(cache.current)) URL.revokeObjectURL(item.src)
    cache.current = {}
    pending.current.clear()
  }
  const controller = useRef(null)
  const [released, markReleased] = useState({})
  const row = rows[at]
  function reset() {
    controller.current?.abort()
    controller.current = null
    fail('')
    loading(false)
    approve(false)
    show(null)
    continueWith(null)
    setCode('')
    clearLocal()
  }
  function dismiss() {
    reset()
    setRows([])
  }
  useEffect(() => {
    setRows(readReceipts())
    return () => {
      controller.current?.abort()
      clearLocal()
    }
  }, [])
  useEffect(() => {
    if (!image) return
    return () => URL.revokeObjectURL(image.url)
  }, [image])
  useEffect(() => {
    if (!row || next) return
    function expire() {
      const fresh = readReceipts()
      if (fresh.length !== rows.length) {
        reset()
        choose(0)
        setRows(fresh)
      }
    }
    const timer = setTimeout(
      expire,
      Math.max(0, Math.min(...rows.map((x) => x.expires)) - Date.now()) + 20,
    )
    window.addEventListener('pageshow', expire)
    document.addEventListener('visibilitychange', expire)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pageshow', expire)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [rows, row, next])
  if (!row) return null
  const replay = issue === 'BILLING_UNKNOWN'
  const previous = rows.findIndex(
    (x) => x.run === row.run && x.index === row.index - 1 && x.tail?.length,
  )
  async function cancelUnused() {
    if (working || controller.current || !validReceipts([row]).length) return
    const abort = new AbortController()
    controller.current = abort
    loading(true)
    const { run, count, index } = row
    try {
      const res = await post(
        'release',
        null,
        { 'x-chain': JSON.stringify({ run, index, count }), 'x-unused-only': 'yes' },
        abort.signal,
      )
      if (!res.ok || !(await res.json()).released) throw Error('NETWORK')
      if (!abort.signal.aborted) {
        markReleased((old) => ({ ...old, [run]: true }))
        if (row.tail && image && !image.canResume) show(null)
        reloadMode()
      }
    } catch {
      if (!abort.signal.aborted) markReleased((old) => ({ ...old, [run]: false }))
    } finally {
      if (controller.current === abort) {
        controller.current = null
        loading(false)
      }
    }
  }
  async function retrieve() {
    if (working || controller.current || (replay && !accepted)) return
    if (!validReceipts([row]).length) {
      reset()
      choose(0)
      setRows(readReceipts())
      return
    }
    const abort = new AbortController()
    controller.current = abort
    loading(true)
    approve(false)
    fail('')
    const { run, count, index } = row
    const chain = { run, count, index, ...(row.tail ? { tail: row.tail } : {}) }
    try {
      if (replay) {
        const response = await post(
          'reconcile',
          null,
          {
            'x-chain': JSON.stringify(chain),
            'x-replay': 'same-request',
            'x-consent': 'adult-rights-review90',
          },
          abort.signal,
        )
        const data = await response.json()
        if (!response.ok || !data.key) throw Error(data.code || 'BILLING_UNKNOWN')
      }
      let canResume = false,
        refundKey = null
      const pollOnly = async (path, body, headers, signal) => {
        if (path !== 'poll' || body) throw Error('INVALID_JOB')
        const r = await post('poll', null, headers, signal)
        canResume = !!row.tail && r.ok && r.headers.get('x-nep-can-resume') === '1'
        if (canResume) refundKey = r.headers.get('x-nep-refunded-step')
        return r
      }
      const file = await runLayer(null, null, '', abort.signal, () => {}, pollOnly, undefined, null, {
        job: chain,
      })
      abort.signal.throwIfAborted()
      if (!validReceipts([row]).length) throw Error('EXPIRED')
      show({
        file,
        canResume,
        refundKey,
        url: URL.createObjectURL(file),
        ext: file.type.split('/')[1] || 'jpg',
      })
    } catch (err) {
      if (!abort.signal.aborted) fail(err.message)
    } finally {
      if (controller.current === abort) {
        controller.current = null
        loading(false)
      }
    }
  }
  async function prepare() {
    if (working || !image?.canResume || !validReceipts([row]).length || !released[row.run]) return
    loading(true)
    const abort = new AbortController()
    controller.current = abort
    try {
      const file = await nextInput(image.file, 1)
      if (!abort.signal.aborted && validReceipts([row]).length) continueWith({ file, src: image.url })
    } catch {
      if (!abort.signal.aborted) fail('INVALID_IMAGE')
    } finally {
      if (controller.current === abort) {
        controller.current = null
        loading(false)
      }
    }
  }
  if (next)
    return (
      <Sheet
        key={row.run}
        title={t('Continue outfit', 'Thử tiếp bộ đồ')}
        close={() => {
          if (!working) dismiss()
        }}
        t={t}
      >
        <Try
          {...{ t, mode, reloadMode, code, setCode, refresh }}
          continuation
          refundedStep={image.refundKey}
          shopping
          ids={row.tail}
          photo={next}
          pending={pending.current}
          cache={cache.current}
          busy={working}
          setBusy={loading}
          addons={[]}
          setAddons={() => {}}
          erase={() => {
            dismiss()
            erase()
          }}
          onFinish={dismiss}
        />
      </Sheet>
    )
  return (
    <Sheet title={t('Recover a preview', 'Lấy lại ảnh thử')} close={dismiss} t={t}>
      <section className="resumePreview">
        <p>
          {t(
            'This tab kept a receipt for 30 minutes. Choose a step to retrieve its image. No portrait or remaining steps will be sent.',
            'Thẻ này giữ mã nhận ảnh trong 30 phút. Chọn bước cần lấy lại. Nếp không gửi ảnh gốc hoặc chạy tiếp các bước còn lại.',
          )}
        </p>
        <label>
          {t('Saved step', 'Bước đã lưu')}
          <select
            value={at}
            disabled={working}
            onChange={(e) => {
              reset()
              choose(Number(e.target.value))
            }}
          >
            {rows.map((x, n) => (
              <option key={x.run + x.index} value={n}>
                {t('Step ', 'Bước ')}
                {x.index + 1}/{x.count} · {t('expires ', 'hết hạn ')}
                {new Date(x.expires).toLocaleTimeString(t('en-GB', 'vi-VN'))}
                {!n ? t(' · latest', ' · mới nhất') : ''}
              </option>
            ))}
          </select>
        </label>
        {image ? (
          <>
            <img
              className="portrait"
              src={image.url}
              alt={t('Recovered AI preview', 'Ảnh AI đã lấy lại')}
            />
            <a
              className="primary wide"
              href={image.url}
              download={'nep-preview-' + (row.index + 1) + '.' + image.ext}
            >
              {t('Download recovered image', 'Tải ảnh đã lấy lại')}
            </a>
          </>
        ) : (
          <>
            {issue && <p role="alert">{errorText(t, issue)}</p>}
            {previous >= 0 && ['REJECTED', 'EXPIRED'].includes(issue) && (
              <button
                className="secondary wide previousStep"
                onClick={() => {
                  reset()
                  choose(previous)
                }}
              >
                {t('Return to the last completed step', 'Về bước đã hoàn tất')}
              </button>
            )}
            {replay && (
              <label className="consent">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => approve(e.target.checked)}
                />
                {t(
                  'I am the consenting adult. Retry the identical reserved request with the original uploads and 90-day review retention. The original credit can be used if that request never arrived.',
                  'Tôi là người trưởng thành đã đồng ý thử ảnh. Gửi lại đúng yêu cầu đã giữ chỗ với ảnh đã tải và thời hạn kiểm tra 90 ngày. Có thể dùng lượt đã giữ nếu yêu cầu trước chưa tới nơi.',
                )}
              </label>
            )}
            <button
              className="primary wide"
              disabled={working || (replay && !accepted)}
              onClick={retrieve}
            >
              {working
                ? t('Checking…', 'Đang kiểm tra…')
                : replay
                  ? t('Retry reserved request', 'Gửi lại yêu cầu đã giữ')
                  : t('Retrieve image · 0 new credits', 'Lấy lại ảnh · 0 lượt mới')}
            </button>
          </>
        )}
        {row.index + 1 < row.count &&
          (released[row.run] ? (
            <p role="status" className="cancelled">
              {t(
                'Unused places released. Submitted steps are unchanged.',
                'Đã trả chỗ chưa dùng. Bước đã gửi vẫn được giữ.',
              )}
            </p>
          ) : (
            <>
              <button
                className="secondary wide releaseUnused"
                disabled={working}
                onClick={cancelUnused}
              >
                {t('Cancel unstarted steps', 'Hủy các bước chưa gửi')}
              </button>
              {released[row.run] === false && (
                <p role="alert">
                  {t(
                    'Could not release unused places. Try again.',
                    'Chưa trả được chỗ trống. Hãy thử lại.',
                  )}
                </p>
              )}
            </>
          ))}
        {image?.canResume &&
          (released[row.run] ? (
            <button className="secondary wide resumeRest" disabled={working} onClick={prepare}>
              {t('Review remaining pieces', 'Xem các món còn lại')} · {row.tail.length}
            </button>
          ) : (
            <p>
              {t(
                'Release unused places first to review the remaining pieces with a new confirmation.',
                'Hủy chỗ chưa dùng trước khi xem và xác nhận lại các món còn lại.',
              )}
            </p>
          ))}
        {image && issue && <p role="alert">{errorText(t, issue)}</p>}
        <button
          className="link wide"
          onClick={() => {
            forgetReceipts()
            dismiss()
          }}
        >
          {t('Forget receipts in this tab', 'Xóa mã nhận ảnh trong thẻ này')}
        </button>
        <details>
          <summary>{t('Remove server links', 'Gỡ liên kết máy chủ')}</summary>
          <p>
            {t(
              'Unlink all previews in every Nếp tab in this browser. Clothsy can retain uploads for 35 days and review copies for 90 days.',
              'Gỡ mọi liên kết ảnh trong các thẻ Nếp của trình duyệt. Clothsy có thể giữ ảnh tải lên 35 ngày và bản kiểm tra 90 ngày.',
            )}
          </p>
          <button
            className="danger"
            onClick={() => {
              dismiss()
              erase()
            }}
          >
            {t('Unlink all previews', 'Gỡ tất cả liên kết ảnh')}
          </button>
        </details>
      </section>
    </Sheet>
  )
}
