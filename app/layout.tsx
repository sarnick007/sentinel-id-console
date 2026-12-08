import type { Metadata, Viewport } from 'next'
import { ThemeScript } from '@/components/theme-toggle'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'SENTINEL-ID · Universal bridge from human intent to verified action',
    template: '%s · SENTINEL-ID',
  },
  description:
    'Gemini-powered triage and evidence-first identity document screening for officers. Messy real-world input becomes structured, verified, life-saving action — with a human in the loop.',
  applicationName: 'SENTINEL-ID',
  keywords: ['Gemini', 'document verification', 'identity fraud', 'emergency triage', 'India', 'PromptWars'],
  authors: [{ name: 'SENTINEL-ID' }],
  robots: { index: true, follow: true },
  openGraph: {
    title: 'SENTINEL-ID — human intent to verified action',
    description:
      'Voice notes, photos, SMS and messy papers become structured, verified action plans. Gemini reads intent; deterministic checks verify it; a human decides.',
    type: 'website',
  },
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
  formatDetection: { telephone: false, email: false, address: false },
}

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#080a0d' },
    { media: '(prefers-color-scheme: light)', color: '#f7f6f2' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <a href="#main" className="sr-only">
          Skip to main content
        </a>
        <div id="main">{children}</div>
      </body>
    </html>
  )
}
