import type { Metadata } from 'next'
import './fonts.css'
import './globals.css'
import './polish.css'
import './store.css'
import './navigation.css'
import './campaign.css'
import './palette.css'

export const metadata: Metadata = {
  title: 'Nếp · Shop & style',
  description:
    'Discover clothing, pair a piece with your own wardrobe and try on a look in English or Vietnamese.',
  icons: { icon: '/favicon.svg' },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {/* Only knock out the near-white studio backdrop on catalogue thumbnails.
            Colored card surfaces must not tint fabric, especially light denim. */}
        <svg width="0" height="0" aria-hidden="true" className="photoFilters">
          <defs>
            <filter
              id="white-backdrop"
              colorInterpolationFilters="sRGB"
              x="0"
              y="0"
              width="100%"
              height="100%"
            >
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .333 .333 .334 0 0"
              />
              <feComponentTransfer result="fabric">
                <feFuncA type="linear" slope="-42" intercept="42" />
              </feComponentTransfer>
              <feComposite in="SourceGraphic" in2="fabric" operator="in" />
            </filter>
          </defs>
        </svg>
        {children}
      </body>
    </html>
  )
}
