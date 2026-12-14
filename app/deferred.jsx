'use client'

import { lazy, Suspense } from 'react'

// Fetch the heavier photo workflows only when the shopper intends to use them.
// A slow chunk must leave the header, close button and shopping state available.
const forms = () => import('./forms')
const closet = () => import('./wardrobe')
export const warmTry = () => void forms().catch(() => {})
export const warmWardrobe = () => void closet().catch(() => {})

function LoadError({ t }) {
  return (
    <div role="alert" className="empty">
      {t(
        'Could not load this tool. Check your connection and reload the page.',
        'Không tải được tính năng này. Hãy kiểm tra kết nối rồi tải lại trang.',
      )}
    </div>
  )
}

function defer(load, name) {
  const Tool = lazy(() =>
    load().then(
      (module) => ({ default: module[name] }),
      () => ({ default: LoadError }),
    ),
  )
  return function DeferredTool(props) {
    return (
      <Suspense
        fallback={
          <p className="empty" role="status">
            {props.t('Loading…', 'Đang tải…')}
          </p>
        }
      >
        <Tool {...props} />
      </Suspense>
    )
  }
}

export const Try = defer(forms, 'Try')
export const Brand = defer(forms, 'Brand')
export const Wardrobe = defer(closet, 'Wardrobe')
