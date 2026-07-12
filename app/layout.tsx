import type { Metadata, Viewport } from 'next'
import { Inter, Playfair_Display } from 'next/font/google'
import { Toaster } from 'sonner'
import { PwaRegister } from '@/components/PwaRegister'
import { CapacitorBoot } from '@/components/CapacitorBoot'
import { NativeIntro } from '@/components/NativeIntro'
import { AnalyticsProvider } from '@/components/AnalyticsProvider'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
})

export const viewport: Viewport = {
  themeColor: '#0F0D0B',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  title: 'Tabi — Planificador de viajes',
  description: 'Planifica, organiza y comparte tus viajes en equipo. Itinerarios día a día, mapas y colaboración en tiempo real.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Tabi',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  openGraph: {
    type: 'website',
    title: 'Tabi — Planificador de viajes',
    description: 'Planifica y comparte tus viajes en equipo. Itinerarios, mapas y presupuesto en un solo lugar.',
    siteName: 'Tabi',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${playfair.variable}`} suppressHydrationWarning data-tabi-commit={process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'}>
      <head>
        {/* Prevent flash of wrong theme */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{if(localStorage.getItem('tabi-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}})()` }} />
        <meta name="tabi-build" content={process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'} />
      </head>
      <body className="font-sans antialiased">
        <CapacitorBoot />
        <NativeIntro />
        <PwaRegister />
        <AnalyticsProvider />
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              fontFamily: 'var(--font-inter)',
              borderRadius: '12px',
              border: '1px solid rgba(26,23,20,0.08)',
            },
          }}
        />
      </body>
    </html>
  )
}
