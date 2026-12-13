import type { Metadata } from 'next'
import '@fontsource-variable/newsreader'
import '@fontsource-variable/newsreader/wght-italic.css'
import '@fontsource-variable/dm-sans'
import './globals.css'
import './polish.css'

export const metadata: Metadata = {
  title: 'Nếp · One change, two occasions',
  description:
    'A bilingual outfit studio for real days. Style, compare sizes and preview a look across labels.',
  icons: { icon: '/favicon.svg' },
}
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
