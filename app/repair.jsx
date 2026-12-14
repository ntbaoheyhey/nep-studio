'use client'
import { byId, labels, occasions } from '../lib/catalog.mjs'
import { recover } from '../lib/repair.mjs'
import { ArrowLeftRight, CircleAlert, Check } from 'lucide-react'
const money = (n) => n.toLocaleString('vi-VN') + ' ₫'
export function Repair({ t, look, q, ranked, accept, recovery, more, measure }) {
  const r = recovery || recover(look, q, ranked)
  if (!r) return null
  const item = (id) => t(byId[id].en, byId[id].vi)
  const c = r.changes[0],
    hasBudget = q.budget != null && q.budget !== ''
  return (
    <section className="repair" aria-label={t('Adjust this look', 'Chỉnh bộ đang mặc')}>
      <small>
        <CircleAlert />
        {r.wrong.length
          ? r.evidence.every((e) => e.unavailable)
            ? t('Matching size sold out', 'Cỡ phù hợp đã hết hàng')
            : t('Size mismatch', 'Chưa khớp số đo')
          : t('Over budget', 'Vượt ngân sách') + ' · ' + money(r.short)}
      </small>
      {r.evidence.map((e) =>
        e.unavailable ? (
          <p key={e.id}>
            {item(e.id)} ·{' '}
            {t(
              'No matching size is available. Choose an alternative or mark this piece as owned.',
              'Không còn cỡ phù hợp. Chọn món thay thế hoặc đánh dấu đã có món này.',
            )}
          </p>
        ) : (
          <p key={e.id}>
            {item(e.id)} · {t('Closest size', 'Cỡ gần nhất')} {e.label}.{' '}
            {e.errors
              .map(
                (x) =>
                  t(...labels[x.k]) +
                  ' ' +
                  x.value +
                  ' cm · ' +
                  Number(x.miss.toFixed(1)) +
                  ' cm ' +
                  (x.value < x.low ? t('below', 'dưới') : t('above', 'trên')) +
                  ' ' +
                  (x.value < x.low ? x.low : x.high) +
                  ' cm',
              )
              .join(' · ')}
            .
          </p>
        ),
      )}
      {r.locked.length > 0 && (
        <p>
          {t('Unpin to replace', 'Bỏ ghim để thay')} · {r.locked.map(item).join(', ')}
        </p>
      )}
      {c ? (
        <>
          <h3>
            {c.option.a.includes(c.to) && c.option.b.includes(c.to)
              ? t('Swap once for both looks', 'Thay một món cho hai bộ')
              : t('One swap for ', 'Đổi một món cho ') +
                t(...occasions[c.option.a.includes(c.to) ? q.first : q.second]).toLowerCase()}
          </h3>
          <div className="replace">
            <div>
              <img src={byId[c.from].thumb} alt={item(c.from)} />
              <s>{item(c.from)}</s>
            </div>
            <ArrowLeftRight />
            <div>
              <img src={byId[c.to].thumb} alt={item(c.to)} />
              <b>{item(c.to)}</b>
            </div>
          </div>
          <div className="evidence">
            {c.fit.row ? (
              <>
                <b>
                  {byId[c.to].brand} · {t('Size ', 'Cỡ ') + c.fit.row.label}
                </b>
                <span>
                  {c.fit.details
                    .map((d) => t(...labels[d.field]) + ' ' + d.range.join('–') + ' cm')
                    .join(' · ')}
                </span>
              </>
            ) : null}
            {c.pending && (
              <button className="link" onClick={measure}>
                {t('Fit unconfirmed · Add measurements', 'Chưa xác nhận cỡ · Thêm số đo')}
              </button>
            )}
          </div>
          <div className="newTotal">
            <div>
              {t('New total', 'Tổng mới')}
              <b>{money(c.option.spend)}</b>
            </div>
            <div>
              {hasBudget
                ? t('Left to spend', 'Còn dư')
                : c.delta <= 0
                  ? t('You save', 'Tiết kiệm')
                  : t('Extra', 'Thêm')}
              <b>{money(hasBudget ? q.budget - c.option.spend : Math.abs(c.delta))}</b>
            </div>
          </div>
          <details>
            <summary>{t('Check the full plan', 'Xem cả hai bộ')}</summary>
            {['a', 'b'].map((k) =>
              c.option[k].length > 0 ? (
                <p key={k}>
                  <b>{t(...occasions[k === 'a' ? q.first : q.second])}</b> ·{' '}
                  {c.option[k].map(item).join(', ')}
                </p>
              ) : null,
            )}
          </details>
          <button className="primary wide" onClick={() => accept(q, c.option)}>
            {t('Apply one swap', 'Thay một món')}
          </button>
          {more && (
            <button className="link wide" onClick={more}>
              {t('See other combinations', 'Xem cách phối khác')}
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            {t('One swap cannot fix this.', 'Một lần đổi chưa giải quyết được.')}
            {!r.alternative &&
              ' ' +
                (r.gap
                  ? t('Minimum extra budget ', 'Cần thêm tối thiểu ') + money(r.gap)
                  : t(
                      'No matching plan with the current filters.',
                      'Không có bộ nào với điều kiện này.',
                    ))}
          </p>
          {r.alternative && (
            <button className="secondary wide" onClick={() => accept(q, r.alternative)}>
              {t('Rebuild the plan', 'Phối lại')} · {money(r.alternative.spend)}
            </button>
          )}
        </>
      )}
    </section>
  )
}
