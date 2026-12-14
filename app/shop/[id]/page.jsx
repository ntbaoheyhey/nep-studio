import { availableUnits } from '../../../lib/stock.mjs'
import { byId } from '../../../lib/catalog.mjs'

export default async function Product({ params, searchParams }) {
  const { id } = await params
  const query = await searchParams
  const p = byId[id]
  const vi = query.lang === 'vi'
  const t = (en, vn) => (vi ? vn : en)
  const qty = typeof query.qty === 'string' && /^[1-9]$/.test(query.qty) ? Number(query.qty) : 1
  const fromShop = query.from === 'shop'
  const size = p?.chart?.find((row) => row.label === query.size)?.label
  return (
    <main className="shop" lang={vi ? 'vi' : 'en'}>
      <div className="labelHead">
        <a className="logo" href="/">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          Nếp
        </a>
        <span>{t('Demo store', 'Cửa hàng mẫu')}</span>
      </div>
      {p?.id ? (
        <div className="paper">
          <div className="labelImage">
            <img src={p.thumb} alt={t(p.en, p.vi)} />
          </div>
          <div className="labelDetails">
            <small>{p.brand}</small>
            <h1>{t(p.en, p.vi)}</h1>
            {size && qty > availableUnits(p, size) && (
              <p className="warning" role="alert">
                {t(
                  'Selected quantity unavailable. Return to choose another size or quantity.',
                  'Số lượng đã chọn không đủ. Quay lại để đổi cỡ hoặc số lượng.',
                )}
              </p>
            )}
            <div className="labelVariant">
              <b>{(p.price * qty).toLocaleString('vi-VN')} ₫</b>
              <span>
                {size
                  ? t('Size ', 'Cỡ ') + size
                  : t('Browse only · choose size in Nếp', 'Xem mẫu · chọn cỡ tại Nếp')}
              </span>
            </div>
            <p className="quantity">
              {t('Quantity', 'Số lượng')} · {qty} × {p.price.toLocaleString('vi-VN')} ₫
            </p>
            <p>
              {t(
                'Fictional label storefront. No stock is reserved. This demo accepts no orders or payments.',
                'Trang thử nghiệm của thương hiệu hư cấu. Không giữ hàng, nhận đơn hoặc thanh toán.',
              )}
            </p>
            <a className="primary wide" href={fromShop ? '/#product/' + p.id : '/#studio'}>
              {fromShop
                ? t('Return to product', 'Về sản phẩm')
                : t('Return to studio', 'Về phòng phối đồ')}
            </a>
          </div>
        </div>
      ) : (
        <div className="empty">
          <h1>{t('Piece unavailable', 'Không tìm thấy sản phẩm')}</h1>
          <a className="primary" href="/">
            {t('Browse pieces', 'Xem bộ sưu tập')}
          </a>
        </div>
      )}
    </main>
  )
}
