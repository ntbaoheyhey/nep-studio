import { byId } from '../../../lib/catalog.mjs'
export default async function Product({ params, searchParams }) {
  const { id } = await params,
    query = await searchParams,
    p = byId[id],
    vi = query.lang === 'vi'
  if (!p?.id)
    return (
      <main>
        <a href="/">Nếp</a>
      </main>
    )
  return (
    <main className="shop">
      <a href="/">Nếp</a>
      <div className="paper">
        <img src={p.thumb} alt={vi ? p.vi : p.en} />
        <div>
          <small>{p.brand}</small>
          <h1>{vi ? p.vi : p.en}</h1>
          <p>
            {p.price.toLocaleString('vi-VN')} ₫ · {vi ? 'Cỡ' : 'Size'} {query.size || '—'}
          </p>
          <p>
            {vi
              ? 'Trang thử nghiệm của thương hiệu hư cấu. Không nhận đơn hoặc thanh toán.'
              : 'Fictional label storefront. This demo accepts no orders or payments.'}
          </p>
          <a className="primary" href="/#studio">
            {vi ? 'Về phòng thử' : 'Return to studio'}
          </a>
        </div>
      </div>
    </main>
  )
}
