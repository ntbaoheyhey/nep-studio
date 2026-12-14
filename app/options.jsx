'use client'
import { useState } from 'react'
import { byId, occasions } from '../lib/catalog.mjs'
import { advise, unique, total } from '../lib/engine.mjs'
import { excluding } from '../lib/choice.mjs'
import { MinusCircle } from 'lucide-react'
const money = (n) => n.toLocaleString('vi-VN') + ' ₫'
function Witness({ o, q, t }) {
  const repeat = o.slots === 0
  return (
    <>
      <div className="witness">
        {unique(o.a, o.b).map((id) => {
          const p = byId[id],
            fit = advise(p, q.body, q.owned?.includes(id))
          return (
            <div key={id}>
              <img src={p.thumb} alt={t(p.en, p.vi)} />
              <span>{t(p.en, p.vi)}</span>
              <b>{fit.row?.label || t('Fit pending', 'Chưa đo')}</b>
            </div>
          )
        })}
      </div>
      <p>
        {o.count} {t('to buy', 'món mua')} ·{' '}
        {repeat
          ? t('Nothing extra to pack', 'Không cần mang thêm')
          : t('Pack ', 'Mang thêm ') +
            (o.b
              .filter((i) => !o.a.includes(i))
              .map((i) => t(byId[i].en, byId[i].vi))
              .join(', ') || t('nothing', 'không cần'))}
      </p>
    </>
  )
}
export function Without({ t, q, look, id, cache, apply }) {
  const [active, setActive] = useState(false)
  const r = active ? excluding(look, q, id, cache) : null
  const describe = (arr) => arr.map((i) => t(byId[i].en, byId[i].vi)).join(', ') || '—'
  return (
    <>
      <button className="link wide" aria-expanded={active} onClick={() => setActive(!active)}>
        <MinusCircle />
        {t('What if I skip this?', 'Nếu bỏ món này?')}
      </button>
      {r && (
        <section className="whyBuy" aria-live="polite">
          {r.best ? (
            <>
              <small>
                {t('Without ', 'Không gồm ')}
                {describe([id])}
              </small>
              <Witness o={r.best} q={q} t={t} />
              <p>
                {t('Remove', 'Bỏ')} · {describe(r.drop)}
                <br />
                {t('Add', 'Thêm')} · {describe(r.add)}
              </p>
              <p>
                {r.steps - r.kept} {t('new preview steps', 'bước tạo ảnh mới')} · {r.kept}{' '}
                {t('reused', 'đã có')}
              </p>
              <div className="flex delta">
                <b>{money(r.best.spend)}</b>
                <span className={r.delta > 0 ? 'warning' : ''}>
                  {r.delta === 0
                    ? t('Same price', 'Bằng giá')
                    : (r.delta > 0 ? '+' : '') + money(r.delta)}
                </span>
              </div>
              <button className="primary wide" onClick={() => apply(r.next, r.best)}>
                {t('Use this backup', 'Chọn bộ thay thế')}
              </button>
            </>
          ) : (
            <p>
              {r.error === 'locked'
                ? t(
                    'Pinned. Remove the pin before excluding this piece.',
                    'Đang ghim. Bỏ ghim trước khi loại món này.',
                  )
                : r.gap
                  ? t(
                      'Without this piece, the least expensive plan exceeds your limit by ',
                      'Nếu bỏ món này, bộ rẻ nhất vượt mức ',
                    ) + money(r.gap)
                  : t(
                      'No matching plan remains in this collection with these filters.',
                      'Không còn bộ phù hợp với điều kiện và bộ sưu tập này.',
                    )}
            </p>
          )}
        </section>
      )}
    </>
  )
}
export function Strategy({ t, list, q, apply, current, compact = false }) {
  const { repeat, distinct, one, independent, any } = list.choices || {}
  if (
    !q.second ||
    !repeat ||
    q.repeat ||
    (q.budget != null && q.budget !== '' && repeat.spend > q.budget)
  )
    return null
  const changePrice = one?.spend,
    delta = changePrice == null ? 0 : changePrice - repeat.spend
  const shown = current ? total(current, q.owned) : null
  if (compact && list.error !== 'budget' && list.error !== 'change') return null
  return (
    <section className="strategy">
      <small>{t('An option for both occasions', 'Một lựa chọn cho cả hai dịp')}</small>
      <h3>
        {t('Wear it twice', 'Mặc lại cùng một bộ')} · {money(repeat.spend)}
      </h3>
      {shown != null && shown > repeat.spend && (
        <p>
          {t('Less than your current plan by ', 'Ít hơn bộ đang chọn ')}
          <b>{money(shown - repeat.spend)}</b>
        </p>
      )}
      <Witness o={repeat} q={q} t={t} />
      {delta > 0 && (
        <p>
          {t('The cheapest one-change pair costs ', 'Cặp đổi một món rẻ nhất cần thêm ')}
          {money(delta)}
          {t(' more.', '.')}
        </p>
      )}
      <button
        className={compact ? 'primary wide' : 'secondary wide'}
        onClick={() => apply({ ...q, repeat: true }, repeat)}
      >
        {t('Wear it twice', 'Mặc lại cùng một bộ')}
      </button>
      {!compact && (
        <details>
          <summary>{t('Compare the rules', 'So sánh điều kiện')}</summary>
          {[
            [t('Same outfit', 'Một bộ'), repeat],
            [t('Any distinct looks', 'Hai bộ khác nhau'), distinct],
            [t('Exactly one change', 'Đổi một món'), one],
            [t('No restriction', 'Tùy ý'), any],
            [t('Pick separately', 'Chọn riêng'), independent],
          ].map(
            ([n, x]) =>
              x && (
                <div key={n} className="strategyRow">
                  <b>{n}</b>
                  <span>{money(x.spend)}</span>
                  <small>
                    {x.slots} {t(x.slots === 1 ? 'change' : 'changes', 'thay đổi')} · {x.count}{' '}
                    {t('to buy', 'món mua')} · {x.steps} {t('steps', 'bước')}
                    {x.ties > 1 ? ' · ' + x.ties + ' ' + t('ties', 'bộ cùng giá') : ''}
                  </small>
                </div>
              ),
          )}
          {distinct && (
            <p>
              {t('Cheapest distinct pair minus repeat', 'Cặp khác nhau trừ bộ mặc lại')} ·{' '}
              {money(distinct.spend - repeat.spend)}
            </p>
          )}
          {distinct && one && (
            <p>
              {t('One change minus any distinct pair', 'Đổi một món trừ cặp khác nhau')} ·{' '}
              {money(one.spend - distinct.spend)}
            </p>
          )}
          <p className="muted">
            {t(
              'Strategy prices before your spending limit. Owned items count once at zero.',
              'Giá trước giới hạn ngân sách. Món đã sở hữu tính bằng 0.',
            )}
          </p>
        </details>
      )}
    </section>
  )
}
