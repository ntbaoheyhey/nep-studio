'use client'

import { useEffect } from 'react'
import { Heart, Menu, Search, ShoppingBag, Sparkles } from 'lucide-react'

// The same controls stay mounted while routes and navigation panels change.
export function NavigationLinks({ t, current, activate, menu = false }) {
  const links = [
    ['shop', t('Shop', 'Cửa hàng')],
    ['studio', t('Studio', 'Phối đồ')],
    ['catalog', t('Collection', 'Bộ sưu tập')],
    ['chat', t('Ask stylist', 'Hỏi phối đồ'), t('Stylist', 'Tư vấn')],
    ['fit', t('My fit', 'Số đo')],
  ]
  return links.map(([key, label, short]) => {
    const panel = key === 'catalog' || key === 'chat'
    return (
      <button
        key={key}
        data-section={key}
        aria-current={current === key ? 'page' : undefined}
        aria-expanded={panel ? current === key : undefined}
        aria-haspopup={panel || key === 'fit' ? 'dialog' : undefined}
        onClick={(event) => {
          if (!menu) event.currentTarget.focus({ preventScroll: true })
          activate(key)
        }}
      >
        {key === 'chat' && <Sparkles aria-hidden="true" />}
        {short && !menu ? (
          <>
            <span className="navFull">{label}</span>
            <span className="navShort">{short}</span>
          </>
        ) : (
          label
        )}
      </button>
    )
  })
}
export function SiteHeader({
  t,
  vi,
  language,
  current,
  activate,
  searching,
  favoriteOnly,
  saved,
  bag,
  studio,
}) {
  // Keyboard traversal can otherwise land under the fixed bars after a manual scroll.
  useEffect(() => {
    function reveal({ target }) {
      if (
        !target.closest('main') ||
        target.tabIndex < 0 ||
        target.closest('.call,.crumbs,.catalogueBar')
      )
        return
      requestAnimationFrame(() => {
        if (target !== document.activeElement || !target.matches(':focus-visible')) return
        const bounds = target.getBoundingClientRect()
        const mast = document.querySelector('.siteHeader').getBoundingClientRect()
        const rail = document.querySelector('.catalogueBar,.crumbs')
        const call = document.querySelector('.call')
        const top = mast.bottom + (rail?.offsetHeight || 0) + 6
        const bottom =
          (call && getComputedStyle(call).position === 'fixed'
            ? call.getBoundingClientRect().top
            : innerHeight) - 6
        if (bounds.height > bottom - top && bounds.bottom > top && bounds.top < bottom) return
        if (bounds.top < top) window.scrollBy(0, bounds.top - top)
        else if (bounds.bottom > bottom) window.scrollBy(0, bounds.bottom - bottom)
      })
    }
    document.addEventListener('focusin', reveal)
    return () => document.removeEventListener('focusin', reveal)
  }, [])
  return (
    <div className="mastSlot">
      <header className="siteHeader">
        <div className="bar">
          <button className="logo" aria-label="Nếp" onClick={() => activate('home')}>
            <img src="/nep-bow.svg" alt="" width="40" height="40" />
            Nếp
          </button>
          <nav aria-label={t('Main navigation', 'Điều hướng chính')}>
            <NavigationLinks {...{ t, current, activate }} />
          </nav>
          <div className="tools">
            <button
              className="language"
              title={vi ? 'Switch to English' : 'Chuyển sang tiếng Việt'}
              onClick={language}
            >
              {vi ? 'EN' : 'VI'}
            </button>
            <button
              className="ico"
              aria-label={t('Search', 'Tìm kiếm')}
              aria-pressed={searching}
              onClick={() => activate('search')}
            >
              <Search />
            </button>
            <button
              className="ico"
              aria-pressed={favoriteOnly}
              aria-label={t('Saved pieces', 'Món đã lưu')}
              onClick={() => activate('saved')}
            >
              <Heart fill={favoriteOnly ? 'currentColor' : 'none'} />
              {saved > 0 && <i>{saved}</i>}
            </button>
            <button
              className="ico"
              aria-label={t('Shopping bag', 'Giỏ hàng')}
              onClick={() => activate('bag')}
            >
              <ShoppingBag />
              {bag > 0 && <i>{bag}</i>}
            </button>
            <button
              className="ico mobile"
              aria-label={studio ? t('Studio menu', 'Trình đơn') : t('Menu', 'Trình đơn')}
              aria-haspopup="dialog"
              onClick={() => activate('menu')}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
    </div>
  )
}
