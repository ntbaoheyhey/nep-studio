import type { Metadata } from 'next'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/newsreader/wght-italic.css'
import '@fontsource-variable/dm-sans'
import './globals.css'
import './polish.css'
import './store.css'
import './navigation.css'

export const metadata: Metadata = {
  title: 'Nếp · Shop & style',
  description:
    'Discover clothing, pair a piece with your own wardrobe and try on a look in English or Vietnamese.',
  icons: { icon: '/favicon.svg' },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
