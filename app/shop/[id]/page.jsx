import { byId } from '../../../lib/catalog.mjs'

export default async function Product({ params, searchParams }) {
  const { id } = await params
  const query = await searchParams
  const p = byId[id]
  const vi = query.lang === 'vi'
  const t = (en, vn) => (vi ? vn : en)
  const fromShop = query.from === 'shop'
  const size = p?.chart?.find((row) => row.label === query.size)?.label
  return (
    <main className="shop" lang={vi ? 'vi' : 'en'}>
      <div className="labelHead">
        <a className="logo" href="/">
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
            <div className="labelVariant">
              <b>{p.price.toLocaleString('vi-VN')} ₫</b>
              <span>{size ? t('Size ', 'Cỡ ') + size : t('Size not selected', 'Chưa chọn cỡ')}</span>
            </div>
            <p>
              {t(
                'Fictional label storefront. This demo accepts no orders or payments.',
                'Trang thử nghiệm của thương hiệu hư cấu. Không nhận đơn hoặc thanh toán.',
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
