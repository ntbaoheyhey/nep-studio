'use client'
import { Strategy } from './options'
import { Repair } from './repair'
import { recover } from '../lib/repair.mjs'
import { useState, useRef, useLayoutEffect } from 'react'
import {
  X,
  Check,
  Plus,
  Send,
  Moon,
  BriefcaseBusiness,
  CalendarDays,
  Plane,
  Coffee,
  PartyPopper,
} from 'lucide-react'
import { catalog, byId, labels, occasions } from '../lib/catalog.mjs'
import {
  advise,
  unique,
  plan,
  parse,
  editPlan,
  amendPlan,
  reversePlan,
  scheduleFor,
} from '../lib/engine.mjs'
import { dims } from '../lib/validate.mjs'
export const money = (n) => Number(n).toLocaleString('vi-VN') + ' ₫'
export const ocIcon = {
  work: BriefcaseBusiness,
  dinner: Moon,
  weekend: Coffee,
  event: PartyPopper,
  travel: Plane,
}
export const showIds = (ids) => [ids[1], ids[0], ids[2]].filter(Boolean)
export const keyFor = (ids) => ids.join('-')
export function Sheet({ title, close, children, big = false, t, panel = '', kind }) {
  const el = useRef(null)
  const onDismiss = useRef(close)
  onDismiss.current = close
  useLayoutEffect(() => {
    const e = el.current
    // WebKit does not focus buttons on pointer activation.
    const active = document.activeElement
    const trigger =
      panel && active === document.body
        ? document.querySelector('nav [data-section="' + panel + '"]')
        : active
    const page = panel ? document.querySelector('main') : null
    const previous = document.body.style.overflow
    // Navigation panels keep the masthead interactive. Private forms remain fully modal.
    if (panel) {
      e.show()
      if (page) page.inert = true
    } else e.showModal()
    document.body.style.overflow = 'hidden'
    function escape(event) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        onDismiss.current()
      }
    }
    if (panel) document.addEventListener('keydown', escape)
    const viewport = window.visualViewport
    function syncViewport() {
      e.toggleAttribute('data-short', viewport.scale === 1 && viewport.height <= 520)
      if (viewport.scale === 1) e.style.setProperty('--available-height', viewport.height + 'px')
      else e.style.removeProperty('--available-height')
    }
    if (viewport && panel) {
      syncViewport()
      viewport.addEventListener('resize', syncViewport)
    }
    return () => {
      document.removeEventListener('keydown', escape)
      viewport?.removeEventListener('resize', syncViewport)
      e.close()
      if (page) page.inert = false
      document.body.style.overflow = previous
      if (trigger?.isConnected && document.activeElement === document.body)
        trigger.focus({ preventScroll: true })
    }
  }, [panel])
  function reveal(event) {
    const node = event.target,
      host = event.currentTarget
    requestAnimationFrame(() => {
      if (!node.isConnected || node !== document.activeElement) return
      const bar = node.closest('.foot,.panelTools')
      if (bar && getComputedStyle(bar).position === 'sticky') return
      const bounds = node.getBoundingClientRect()
      const area = host.getBoundingClientRect()
      const pin = host.querySelector('.panelTools')
      const foot = host.querySelector('.foot')
      const top =
        pin &&
        getComputedStyle(pin).position === 'sticky' &&
        pin.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING
          ? area.top + pin.offsetHeight
          : area.top
      const bottom =
        foot && getComputedStyle(foot).position === 'sticky'
          ? Math.min(area.bottom, foot.getBoundingClientRect().top)
          : area.bottom
      if (bounds.height > bottom - top - 12) host.scrollBy(0, bounds.top - top - 4)
      else if (bounds.top < top + 6) host.scrollBy(0, bounds.top - top - 8)
      else if (bounds.bottom > bottom - 6) host.scrollBy(0, bounds.bottom - bottom + 8)
    })
  }
  return (
    <>
      {panel && <div className="navShade" aria-hidden="true" onClick={close} />}
      <dialog
        ref={el}
        aria-label={title}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
        onClick={(e) => {
          if (e.target === el.current) close()
        }}
        className={[big ? 'big' : '', panel ? 'navDialog' : ''].join(' ')}
        data-panel={panel || undefined}
        data-sheet={panel || kind}
      >
        <div className="tray">
          <div className="sheethead">
            <h2>{title}</h2>
            <button aria-label={t('Close', 'Đóng')} className="ico" onClick={close}>
              <X />
            </button>
          </div>
          <div className="content" onFocusCapture={reveal}>
            {children}
          </div>
        </div>
      </dialog>
    </>
  )
}
export function Look({ ids, t, result, small = false }) {
  const k = keyFor(ids),
    hero = { 'b1-t1': 'story', 'b1-t1-o1': 'evening' }[k]
  const caption = result
    ? t('AI try-on · Clothsy', 'Ảnh thử AI · Clothsy')
    : hero
      ? t('AI editorial', 'Ảnh mẫu AI')
      : t('Outfit board', 'Bảng phối đồ')
  return (
    <div className={'look ' + (small ? 'mini ' : '') + (result ? 'personal' : '')}>
      {hero || result ? (
        <img
          className="scene"
          key={result || hero}
          src={result || '/img/' + hero + '.webp'}
          alt={caption + ' · ' + ids.map((id) => t(byId[id].en, byId[id].vi)).join(', ')}
          fetchPriority={small ? 'auto' : 'high'}
        />
      ) : (
        <div className={'board ' + (ids[2] ? 'three' : '')}>
          {showIds(ids).map((id) => (
            <img
              className={byId[id].category}
              key={id}
              alt={t(byId[id].en, byId[id].vi)}
              src={byId[id].thumb}
            />
          ))}
        </div>
      )}
      <span className="caption">{caption}</span>
    </div>
  )
}
export function ProductImg({ p, t }) {
  return (
    <div className="swatch">
      <img src={p.thumb} loading="lazy" alt={t(p.en, p.vi)} />
    </div>
  )
}
export function Occasions({ t, value, set, exclude }) {
  return (
    <div className="chips">
      {Object.entries(occasions)
        .filter(([k]) => k !== exclude)
        .map(([k, s]) => {
          let Icon = ocIcon[k]
          return (
            <button key={k} aria-pressed={value === k} className="chip" onClick={() => set(k)}>
              <Icon />
              {t(...s)}
            </button>
          )
        })}
    </div>
  )
}
export function Profile({
  t,
  look,
  q,
  apply: applyLook,
  body,
  update,
  all,
  selected,
  setSize,
  open,
}) {
  const [form, setForm] = useState(body)
  const [err, setErr] = useState('')
  function apply(e) {
    e.preventDefault()
    update(form)
    setErr(t('Saved on this device.', 'Đã lưu trên máy.'))
  }
  return (
    <>
      <p>
        {t(
          'Use your body measurements in cm. Measure over a thin layer with a level tape.',
          'Nhập số đo cơ thể (cm). Đo sát qua lớp áo mỏng, giữ dây ngang.',
        )}
      </p>
      <form onSubmit={apply}>
        <div className="grid3">
          {['chest', 'waist', 'hips'].map((k) => (
            <label key={k}>
              {t(...labels[k])}
              <input
                type="number"
                min="30"
                max="240"
                step=".1"
                placeholder="cm"
                inputMode="decimal"
                value={form[k] || ''}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="chips fitOptions">
          {['slim', 'regular', 'relaxed'].map((k) => (
            <button
              type="button"
              key={k}
              className="chip"
              aria-pressed={(form.fit || 'regular') === k}
              onClick={() => setForm({ ...form, fit: k })}
            >
              {t(...labels[k])}
            </button>
          ))}
        </div>
        <div className="flex">
          <button className="primary grow">{t('Save my fit', 'Lưu số đo')}</button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setForm({})
              update({})
              setErr('')
            }}
          >
            {t('Clear', 'Xóa')}
          </button>
        </div>
        <p role="status">{err}</p>
      </form>
      <Repair
        t={t}
        look={look}
        q={{ ...q, body: form }}
        measure={() =>
          document.querySelector('dialog input[type=number]:placeholder-shown')?.focus()
        }
        accept={(f, o) => {
          update(form)
          applyLook(f, o)
        }}
      />
      <p className="muted">
        {t(
          'Recommendations use each label’s body ranges. Fit preference breaks ties. Length is a garment measurement.',
          'Mỗi hãng dùng khoảng số đo riêng. Ưu tiên dáng khi có hai cỡ cùng vừa. Chiều dài đo trên trang phục.',
        )}
      </p>
      {all.map((id) => {
        let p = byId[id],
          a = advise(p, form, q.owned?.includes(id))
        return (
          <section className="fit" key={id}>
            <div className="flex">
              <ProductImg p={p} t={t} />
              <div>
                <small>{p.brand}</small>
                <h3>{t(p.en, p.vi)}</h3>
              </div>
            </div>
            {a.row ? (
              <>
                <b>
                  {t('Suggested', 'Đề xuất')} · {a.row.label}
                </b>
                {a.details.map((d) => (
                  <p key={d.field}>
                    {t(...labels[d.field])} {form[d.field]} / {d.range.join('–')} cm ·{' '}
                    {d.edge === 'room'
                      ? t('roomier end', 'thiên rộng')
                      : d.edge === 'snug'
                        ? t('closer fit', 'thiên ôm')
                        : t('within range', 'vừa khoảng')}
                  </p>
                ))}
              </>
            ) : (
              <p className="warning">
                {a.unavailable
                  ? t('Your matching size is sold out.', 'Cỡ phù hợp đã hết hàng.')
                  : a.state === 'missing'
                    ? t('Add ', 'Cần thêm ') + a.missing.map((k) => t(...labels[k])).join(', ')
                    : t(
                        'No single size covers these measurements. Try a different cut.',
                        'Không cỡ nào khớp mọi số đo. Hãy thử phom khác.',
                      )}
              </p>
            )}
            <div className="chips">
              {p.chart.map((r) => (
                <button
                  disabled={r.units === 0 && !q.owned?.includes(id)}
                  title={
                    r.units === 0 && !q.owned?.includes(id) ? t('Sold out', 'Hết hàng') : undefined
                  }
                  aria-pressed={(selected[id] || a.row?.label) === r.label}
                  className="chip size"
                  key={r.label}
                  onClick={() => setSize(id, r.label)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <details>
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
          </section>
        )
      })}
      <button
        className="primary wide"
        onClick={() => {
          update(form)
          open('plan')
        }}
      >
        {t('Find looks with my sizes', 'Phối theo số đo')}
      </button>
    </>
  )
}
export function Catalog({ t, q, ids, apply, swap, side, setModal, owned, toggleOwned }) {
  const [pins, setPins] = useState(
    swap ? ids.filter((id) => byId[id].category !== swap) : q.pins || [],
  )
  const [tab, setTab] = useState(swap || 'top')
  const [pick, setPick] = useState(null)
  const [calendar, updateCalendar] = useState(q)
  const first = calendar.first
  function setFirst(date) {
    if (date === first) return
    const changed = scheduleFor(calendar, date, calendar.second)
    updateCalendar(changed)
    setPins(changed.pins || [])
    setPick(null)
  }
  const next = editPlan({ ...calendar, owned }, { side, swap, pins, first, pick })
  const r = plan(next)
  return (
    <>
      {!swap ? (
        <>
          <p>
            {t(
              'Pin pieces to keep in your first look. We’ll find the rest. Use Mix & match in Shop to add your own clothes.',
              'Ghim món cho bộ đầu. Nếp sẽ phối phần còn lại. Để dùng ảnh đồ riêng, chọn Phối đồ sẵn có trong Cửa hàng.',
            )}
          </p>
          <Occasions t={t} value={first} set={setFirst} exclude={q.second} />
          {calendar.first !== q.first && (
            <p role="status" className="muted">
              {t(
                'The previous date’s pins were cleared. Your other appointment keeps its rules.',
                'Đã bỏ ghim của dịp cũ. Điều kiện của dịp còn lại vẫn giữ nguyên.',
              )}
            </p>
          )}
          <div className="panelTools">
            <div className="segments">
              {['top', 'bottom', 'outer'].map((k) => (
                <button
                  key={k}
                  aria-pressed={tab === k}
                  onClick={(e) => {
                    const scroller = e.currentTarget.closest('.content')
                    const firstRow = scroller.querySelector('.products')
                    const bottom = e.currentTarget
                      .closest('.panelTools')
                      .getBoundingClientRect().bottom
                    const offset = firstRow.getBoundingClientRect().top - bottom
                    if (offset < 0) scroller.scrollBy(0, offset - 12)
                    setTab(k)
                  }}
                >
                  {t(...labels[k])}
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <p>
          {t(
            'Swap this piece. The other occasion keeps its pins and layer rules.',
            'Đổi món này. Dịp còn lại vẫn giữ các món ghim và điều kiện áo khoác.',
          )}
        </p>
      )}
      {swap === 'outer' && ids.length === 3 && (
        <button
          className="chip"
          aria-pressed={pick === 'remove'}
          onClick={() => {
            setPins(pins.filter((id) => id[0] !== 'o'))
            setPick('remove')
          }}
        >
          {t('Remove layer', 'Bỏ áo khoác')}
        </button>
      )}
      <div className="products">
        {catalog
          .filter((p) => p.category === tab)
          .map((p) => {
            const active = pins.includes(p.id)
            return (
              <div className={'tile ' + (active ? 'picked' : '')} key={p.id}>
                <button
                  aria-pressed={active}
                  onClick={() => {
                    setPins([
                      ...pins.filter((id) => byId[id].category !== tab),
                      ...(active ? [] : [p.id]),
                    ])
                    setPick(active ? null : p.id)
                  }}
                >
                  <ProductImg p={p} t={t} />
                  <span className="tag">{active ? <Check /> : <Plus />}</span>
                  <small>{p.brand}</small>
                  <strong>{t(p.en, p.vi)}</strong>
                  {money(p.price)}
                </button>
                <button
                  className="own"
                  aria-pressed={owned.includes(p.id)}
                  onClick={() => toggleOwned(p.id)}
                >
                  {owned.includes(p.id) ? '✓ ' : ''}
                  {t('Already own', 'Tôi đã có')}
                </button>
              </div>
            )
          })}
      </div>
      <div className="foot">
        {swap && pick && r.options.length > 0 && (
          <p className="muted">
            {t('New pieces, counted once', 'Mỗi món chỉ tính một lần')} · {money(r.min)}
          </p>
        )}
        {r.error && <p role="status">{reason(t, r)}</p>}
        <div className="flex">
          <button className="secondary" onClick={() => setModal('plan', swap && !pick ? q : next)}>
            {t('Edit plan', 'Sửa lịch')}
          </button>
          <button
            disabled={!!r.error || (!!swap && !pick)}
            className="primary grow"
            onClick={() => apply(next, r.options[0])}
          >
            {swap
              ? t('Use change', 'Áp dụng')
              : pins.length
                ? t('Complete look', 'Phối đồ') + ' · ' + pins.length
                : t('Suggest an outfit', 'Gợi ý một bộ')}
          </button>
        </div>
      </div>
    </>
  )
}
export function reason(t, r) {
  return (
    {
      budget:
        t('Minimum spend ', 'Tối thiểu ') +
        money(r.min) +
        t('. Add ', '. Cần thêm ') +
        money(r.gap),
      repeat: t(
        'No identical outfit fits both occasions. Switch back to one change.',
        'Không thể mặc lại cùng bộ. Hãy chuyển về đổi một món.',
      ),
      twoChanges: t(
        'Changing both the top and the jacket takes two changes. Allow one piece at both occasions, or remove the jacket rule.',
        'Đổi cả áo và áo khoác cần hai lần thay. Hãy cho phép mặc chung một món hoặc bỏ điều kiện áo khoác.',
      ),
      change: t(
        'No one-change pair. Try one occasion or unpin a piece.',
        'Không có cặp chỉ đổi một món. Bỏ ghim hoặc chọn một dịp.',
      ),
      body: t(
        'No matching size combination. Check your measurements.',
        'Không có bộ vừa số đo. Hãy kiểm tra số đo.',
      ),
      weather: t('Try clearing the weather filter.', 'Thử bỏ lọc thời tiết.'),
      pins: t(
        'A pinned piece conflicts with this plan. Change the occasion or unpin it.',
        'Món ghim không hợp lịch. Hãy đổi dịp hoặc bỏ ghim.',
      ),
      layer: t('Try allowing other layers.', 'Thử thay điều kiện áo khoác.'),
    }[r.error] ||
    t(
      'These filters conflict. Clear a constraint or change the occasion.',
      'Các điều kiện chưa khớp. Bỏ một bộ lọc hoặc đổi dịp.',
    )
  )
}
export function Planner({ t, look, q, apply, chat = false, draft = {}, back }) {
  const [f, setF] = useState(
    draft.first ? { ...draft, body: draft.body || q.body, owned: q.owned } : q,
  )
  const [text, setText] = useState('')
  const [messages, setMessages] = useState([])
  const latest = useRef(null)
  useLayoutEffect(() => {
    const answer = latest.current
    if (!answer) return
    const host = answer.closest('.content')
    const question = answer.previousElementSibling
    const foot = host.querySelector('.foot')
    const height =
      host.clientHeight -
      (foot && getComputedStyle(foot).position === 'sticky' ? foot.offsetHeight : 0)
    const target =
      answer.getBoundingClientRect().bottom - question.getBoundingClientRect().top < height - 64
        ? question
        : answer
    host.scrollBy(0, target.getBoundingClientRect().top - host.getBoundingClientRect().top - 12)
  }, [messages])
  const skipColour = (color) =>
    t(
      'No ' + color.toLowerCase(),
      'Không ' +
        ({
          Black: 'đen',
          Merlot: 'đỏ vang',
          Poppy: 'đỏ tươi',
          Sky: 'xanh trời',
          Navy: 'xanh than',
          Indigo: 'chàm',
          Olive: 'ô liu',
          Sage: 'xanh xám',
          Espresso: 'nâu đậm',
          Denim: 'xanh denim',
          Cream: 'kem',
          Ivory: 'kem ngà',
          Copper: 'đồng',
          Sand: 'be',
          Bone: 'trắng ngà',
        }[color] || color),
    )
  const [asked, setAsked] = useState(chat && !draft.first)
  const noJacket = !!f.noOuter || (f.layer === 'off' && (f.nextLayer === 'off' || !f.nextLayer))
  const result = plan(f)
  const [skip, skipRepair] = useState(null)
  const [measuring, setMeasuring] = useState(false)
  const rescue = asked || skip === f ? null : recover(look, f, result)
  const [dateNotice, announce] = useState(false)
  const change = (o) => {
    if (o.first !== undefined || o.second !== undefined) {
      const updated = scheduleFor(f, o.first ?? f.first, o.second ?? f.second)
      if (updated !== f) announce(true)
      setF(updated)
    } else setF({ ...f, ...o })
  }
  const ask = (s) => {
    if (!s.trim()) return
    const parsed = parse(
      s,
      asked &&
        !f.pins?.length &&
        !f.nextPins?.length &&
        !q.budget &&
        !q.exclude?.length &&
        !q.noOuter &&
        !q.layer
        ? {}
        : f,
    )
    const next = amendPlan(f, parsed)
    if (parsed.first) setAsked(false)
    setF(next)
    setText('')
    const r = plan(next),
      recommend = r.options[0]
    const answer = !Object.keys(parsed).length
      ? t(
          'I missed that. Try an occasion, weather or budget in ₫.',
          'Mình chưa hiểu. Bạn thử nói dịp, thời tiết hoặc ngân sách bằng đồng nhé.',
        )
      : asked && !parsed.first
        ? t('Where are you headed?', 'Bạn định đi đâu?')
        : r.error
          ? reason(t, r)
          : t('I’d pair ', 'Mình chọn ') +
            showIds(recommend.a)
              .map((id) => t(byId[id].en, byId[id].vi))
              .join(' + ') +
            '. ' +
            (recommend.b.length
              ? t(...occasions[next.second]) +
                ' · ' +
                (next.repeat
                  ? t('Wear it again', 'Mặc lại bộ này')
                  : showIds(recommend.b)
                      .map((id) => t(byId[id].en, byId[id].vi))
                      .join(' + ')) +
                '. '
              : '') +
            money(recommend.spend)
    const summary = [
      next.budget != null && next.budget !== ''
        ? t('Budget ', 'Ngân sách ') + money(next.budget)
        : '',
      next.onlyPants ? t('No skirts', 'Không váy') : '',
      next.noOuter || (next.layer === 'off' && next.nextLayer === 'off')
        ? t('No jacket', 'Không áo khoác')
        : '',
      ...[next.first, next.second]
        .filter(Boolean)
        .flatMap((date) =>
          (next.excludeByOccasion?.[date] || []).map(
            (id) => t(...occasions[date]) + ' · ' + t('Skip ', 'Bỏ ') + t(byId[id].en, byId[id].vi),
          ),
        ),
      ...(next.avoid || []).map(skipColour),
      ...[next.first, next.second]
        .filter(Boolean)
        .flatMap((date) =>
          (next.avoidByOccasion?.[date] || []).map(
            (c) => t(...occasions[date]) + ' · ' + skipColour(c),
          ),
        ),
      ...(next.exclude || []).map((id) => t('Skip ', 'Bỏ ') + t(byId[id].en, byId[id].vi)),
    ]
      .filter(Boolean)
      .join(' · ')
    setMessages([...messages.slice(-2), { s, answer, summary }])
  }
  return (
    <>
      {chat && (
        <>
          <div className="bubble">
            {t(
              'What’s on your calendar? I can pair two occasions, work around the weather or set a spending limit.',
              'Lịch của bạn thế nào? Mình có thể phối cho hai dịp, theo thời tiết hoặc ngân sách.',
            )}
          </div>
          {messages.map(({ s, answer, summary }, i) => (
            <div key={i}>
              <p className="mine">
                {s}
                {summary && <span className="heard">{summary}</span>}
              </p>
              <p className="bubble" role="status" ref={i === messages.length - 1 ? latest : null}>
                {answer}
              </p>
            </div>
          ))}
          <form
            className="flex panelTools"
            onSubmit={(e) => {
              e.preventDefault()
              ask(text)
            }}
          >
            <input
              aria-label={t('Message', 'Tin nhắn')}
              maxLength={240}
              placeholder={t('Dinner, no skirts, 1m…', 'Đi ăn tối, không váy, 1 triệu…')}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button aria-label={t('Send', 'Gửi')} className="primary">
              <Send />
            </button>
          </form>
          <div className="chips">
            {[
              t('Office then dinner under 1.5m', 'Đi làm rồi ăn tối dưới 1,5 triệu'),
              t('Hot weekend, no skirts', 'Cuối tuần nóng, không váy'),
            ].map((s) => (
              <button key={s} className="chip" onClick={() => ask(s)}>
                {s}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="ruleHint">
        {t(
          'Studio plans with catalogue pieces. For two occasions, keep the bottom and change the top or add or remove a jacket. Use Mix & match in Shop for your own clothes.',
          'Studio chỉ dùng đồ trong danh mục. Cho hai dịp, giữ quần hoặc váy, rồi đổi áo hoặc thêm hay bỏ áo khoác. Dùng Phối đồ sẵn có trong Cửa hàng để thêm đồ của bạn.',
        )}
      </p>
      {dateNotice && (
        <p className="muted" role="status">
          {t(
            'Pins and restrictions for a removed occasion are cleared. Rules for the other date stay in place.',
            'Đã xóa ghim và điều kiện riêng của dịp vừa bỏ. Điều kiện của dịp còn lại được giữ nguyên.',
          )}
        </p>
      )}
      <h3>{t('First occasion', 'Dịp đầu tiên')}</h3>
      <Occasions
        t={t}
        value={asked ? '' : f.first}
        set={(k) => {
          setAsked(false)
          if (k === f.second) setF(reversePlan(f))
          else change({ first: k })
        }}
      />
      <h3>
        {t('Second occasion', 'Dịp thứ hai')}{' '}
        <span className="muted">{t(' · optional', ' · tùy chọn')}</span>
      </h3>
      <Occasions
        t={t}
        value={f.second}
        exclude={f.first}
        set={(k) => change({ second: f.second === k ? '' : k })}
      />
      {f.second && (
        <div className="chips">
          <button className="link reversePlan" onClick={() => setF(reversePlan(f))}>
            {t('Swap occasions', 'Đảo thứ tự')}
          </button>
          <button className="link" onClick={() => change({ second: '' })}>
            {t('Just one occasion', 'Chỉ một dịp')}
          </button>
        </div>
      )}
      <label>
        {t('Budget for new pieces (₫)', 'Ngân sách mua mới (₫)')}
        <input
          inputMode="numeric"
          type="number"
          min={0}
          placeholder={t('No limit', 'Không giới hạn')}
          value={f.budget ?? ''}
          onChange={(e) =>
            change({ budget: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })
          }
        />
      </label>
      <div className="chips">
        {['hot', 'cool'].map((k) => (
          <button
            key={k}
            className="chip"
            aria-pressed={f.weather === k}
            onClick={() => change({ weather: f.weather === k ? '' : k })}
          >
            {t(...labels[k])}
          </button>
        ))}
        <button
          className="chip"
          aria-pressed={!!f.onlyPants}
          onClick={() => change({ onlyPants: !f.onlyPants })}
        >
          {t('No skirts', 'Không váy')}
        </button>
        <button
          className="chip"
          aria-pressed={noJacket}
          onClick={() =>
            change({
              pins: f.pins?.filter((id) => byId[id].category !== 'outer'),
              nextPins: f.nextPins?.filter((id) => byId[id].category !== 'outer'),
              noOuter: !noJacket,
              layer: noJacket ? 'auto' : 'off',
              nextLayer: noJacket ? 'auto' : 'off',
              blazerOnly: false,
            })
          }
        >
          {t('No jacket', 'Không áo khoác')}
        </button>
      </div>
      {f.second &&
        ((f.layer === 'on' && f.nextLayer === 'off') ||
          (f.layer === 'off' && f.nextLayer === 'on')) && (
          <button
            className="chip"
            onClick={() => change({ layer: 'auto', nextLayer: 'auto', blazerOnly: false })}
          >
            {f.blazerOnly ? 'Blazer' : t('Outerwear', 'Áo khoác')} ·{' '}
            {t(...occasions[f.layer === 'on' ? f.first : f.second])} <X />
          </button>
        )}
      {f.second &&
        f.nextPins?.map((id) => (
          <button
            key={id}
            className="chip"
            onClick={() => change({ nextPins: f.nextPins.filter((k) => k !== id) })}
          >
            {t(...occasions[f.second])} · {t(byId[id].en, byId[id].vi)} <X />
          </button>
        ))}
      {!!f.pins?.length && (
        <div className="chips">
          {f.pins.map((id) => (
            <button
              key={id}
              className="chip"
              onClick={() => change({ pins: f.pins.filter((i) => i !== id) })}
            >
              {t(byId[id].en, byId[id].vi)} <X />
            </button>
          ))}
        </div>
      )}
      {[null, f.first, f.second]
        .filter((date) => date === null || !!date)
        .flatMap((date) => {
          const colors = date ? f.avoidByOccasion?.[date] : f.avoid
          return (colors || []).map((color) => (
            <button
              className="chip colorSkip"
              key={(date || 'all') + color}
              onClick={() => {
                const rest = colors.filter((x) => x !== color)
                change(
                  date
                    ? { avoidByOccasion: { ...f.avoidByOccasion, [date]: rest } }
                    : { avoid: rest },
                )
              }}
            >
              {date ? t(...occasions[date]) + ' · ' : ''}
              {skipColour(color)} <X />
            </button>
          ))
        })}
      {f.style && (
        <button className="chip" onClick={() => change({ style: '' })}>
          {f.style === 'minimal' ? t('Minimal', 'Tối giản') : t('Formal', 'Trang trọng')} <X />
        </button>
      )}
      {f.repeat && (
        <button className="link wide" onClick={() => change({ repeat: false })}>
          {t('Switch to one change', 'Chuyển về đổi một món')}
        </button>
      )}
      {[f.first, f.second].filter(Boolean).flatMap((date) =>
        (f.excludeByOccasion?.[date] || []).map((id) => (
          <button
            className="chip"
            key={date + id}
            onClick={() =>
              change({
                excludeByOccasion: {
                  ...f.excludeByOccasion,
                  [date]: f.excludeByOccasion[date].filter((x) => x !== id),
                },
              })
            }
          >
            {t(...occasions[date])} · {t('Skip ', 'Bỏ ')}
            {t(byId[id].en, byId[id].vi)} <X />
          </button>
        )),
      )}
      {f.exclude?.map((id) => (
        <button
          className="chip"
          key={id}
          onClick={() => change({ exclude: f.exclude.filter((x) => x !== id) })}
        >
          {t('Excluded', 'Đã loại')} · {t(byId[id].en, byId[id].vi)} <X />
        </button>
      ))}
      <div className="flex">
        <button
          className="link"
          onClick={() => setF({ first: f.first, second: f.second, body: q.body, owned: q.owned })}
        >
          {t('Clear filters & pins', 'Bỏ lọc và ghim')}
        </button>
        <button className="link" onClick={() => back(f)}>
          {t('Pick a piece', 'Chọn một món')}
        </button>
      </div>
      {measuring && (
        <fieldset className="inlineBody">
          <legend>{t('Check fit for this plan · cm', 'Kiểm tra cỡ cho lịch này · cm')}</legend>
          <div className="grid3">
            {['chest', 'waist', 'hips'].map((k, i) => (
              <label key={k}>
                {t(...labels[k])}
                <input
                  type="number"
                  inputMode="decimal"
                  min="30"
                  max="240"
                  step=".1"
                  placeholder="cm"
                  autoFocus={i === 0}
                  value={f.body?.[k] || ''}
                  onChange={(e) => change({ body: { ...f.body, [k]: e.target.value } })}
                />
              </label>
            ))}
          </div>
          <p>
            {t(
              'Measurements are saved on this device when you apply a plan.',
              'Số đo sẽ lưu trên thiết bị khi bạn áp dụng.',
            )}
          </p>
        </fieldset>
      )}
      {rescue?.changes.length > 0 && (
        <Repair
          t={t}
          look={look}
          q={f}
          ranked={result}
          accept={apply}
          recovery={rescue}
          measure={() => setMeasuring(true)}
          more={() => skipRepair(f)}
        />
      )}
      {!asked && !rescue?.changes.length && (
        <div
          className={result.error && result.choices?.repeat ? 'alternate' : 'foot'}
          aria-live="polite"
        >
          {result.error ? (
            <>
              <div className="warning">
                {result.error === 'budget' && f.second && !f.repeat
                  ? t('For one change · ', 'Để đổi một món · ')
                  : ''}
                {reason(t, result)}
              </div>
              <Strategy t={t} list={result} q={f} apply={apply} compact />
              {result.gap > 0 && (
                <button className="link wide" onClick={() => change({ budget: result.min })}>
                  {t('Set budget to', 'Đặt mức')} {money(result.min)}
                </button>
              )}
            </>
          ) : (
            <>
              <div className="flex">
                {unique(result.options[0].a, result.options[0].b).map((id) => (
                  <ProductImg key={id} p={byId[id]} t={t} />
                ))}
                <b className="push">{money(result.min)}</b>
              </div>
              {f.second && (
                <p className="muted">
                  {t('Cheapest without the one-change rule', 'Rẻ nhất nếu đổi tùy ý')} ·{' '}
                  {money(result.baseline)}
                </p>
              )}
              <button className="primary wide" onClick={() => apply(f, result.options[0])}>
                {t('Use this plan', 'Chọn phương án này')}
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
