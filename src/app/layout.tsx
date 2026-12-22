import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { about } from '@/data/about'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

// Dirección pública del sitio: de ella salen las URL absolutas al compartir el
// enlace. Vercel expone el dominio de producción (sin protocolo), así que un
// dominio propio se recoge al conectarlo, sin tocar código.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : 'https://sebascm-dev.vercel.app'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: `${about.name} — ${about.role}`,
  description: about.tagline,
  openGraph: {
    title: `${about.name} — ${about.role}`,
    description: about.tagline,
    url: siteUrl,
    siteName: 'sebascm.dev',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${about.name} — ${about.role}`,
    description: about.tagline,
    images: ['/og-image.png'],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} data-scroll-behavior="smooth">
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)]" suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
