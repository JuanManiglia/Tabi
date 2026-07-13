'use client'
import { useState } from 'react'
import { motion } from 'framer-motion'
import { createClient } from '@/lib/supabase/client'
import { TabiLogo } from '@/components/brand/TabiLogo'
import { TabiLoader } from '@/components/brand/TabiLoader'
import { isNativeApp, openOAuthNative } from '@/lib/capacitor'
import { type Locale, LOCALE_COOKIE } from '@/lib/i18n'

const HERO_IMAGE = 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=1200&q=80&auto=format&fit=crop'

const T = {
  es: {
    heroAlt: 'Landscape de viaje',
    heroTitle: 'Tu próxima aventura empieza aquí.',
    heroSub: 'Planifica, organiza y comparte tus viajes en un solo lugar.',
    tagline: 'Planifica viajes con tu gente.',
    google: 'Continuar con Google',
    redirecting: 'Redirigiendo…',
    errOpen: 'No se pudo abrir el inicio de sesión.',
    errBrowser: 'No se pudo abrir el navegador para iniciar sesión.',
    errSignIn: 'No se pudo iniciar sesión. Inténtalo de nuevo.',
    legalPrefix: 'Al continuar aceptas los',
    legalTerms: 'Términos de uso',
    legalAnd: 'y la',
    legalPrivacy: 'Política de privacidad',
  },
  en: {
    heroAlt: 'Travel landscape',
    heroTitle: 'Your next adventure starts here.',
    heroSub: 'Plan, organize and share your trips in one place.',
    tagline: 'Plan trips with your people.',
    google: 'Continue with Google',
    redirecting: 'Redirecting…',
    errOpen: 'Could not open the sign-in page.',
    errBrowser: 'Could not open the browser to sign in.',
    errSignIn: 'Sign-in failed. Please try again.',
    legalPrefix: 'By continuing you agree to the',
    legalTerms: 'Terms of Use',
    legalAnd: 'and the',
    legalPrivacy: 'Privacy Policy',
  },
} as const

// Client component: no server-side resolveLocale(). Cookie del switcher si
// existe; si no, idioma del navegador. 'es' como fallback en SSR.
function detectLocale(): Locale {
  if (typeof document === 'undefined') return 'es'
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=(es|en)`))
  if (match) return match[1] as Locale
  return navigator.language.startsWith('es') ? 'es' : 'en'
}

export default function LoginPage() {
  const [locale] = useState<Locale>(detectLocale)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const t = T[locale]

  const handleGoogleLogin = async () => {
    setLoading(true)
    setError(null)

    const supabase = createClient()

    // Google blocks OAuth inside the Capacitor WebView (Error 403
    // disallowed_useragent). On native we let Supabase hand us the auth URL
    // and open it in the system browser; the deep-link listener in
    // CapacitorBoot finishes the exchange and sets the session.
    if (isNativeApp()) {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: 'app.tabi.travel://login-callback',
          skipBrowserRedirect: true,
        },
      })
      if (oauthError || !data?.url) {
        setError(t.errOpen)
        setLoading(false)
        return
      }
      const opened = await openOAuthNative(data.url)
      if (!opened) {
        setError(t.errBrowser)
        setLoading(false)
      }
      return
    }

    const { error: webError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (webError) {
      setError(t.errSignIn)
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen flex">
      {/* Overlay de maleta mientras conecta con Google */}
      {loading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface/95 backdrop-blur-sm">
          <TabiLoader size={120} label={t.redirecting} />
        </div>
      )}

      {/* Left — hero image (hidden on mobile) */}
      <div className="hidden md:block relative flex-1">
        <img
          src={HERO_IMAGE}
          alt={t.heroAlt}
          className="absolute inset-0 w-full h-full object-cover"
        />
        {/* Vignette — keep: text sits directly over photo */}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/20 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10">
          <p className="font-display text-display-sm text-white text-balance leading-snug">
            {t.heroTitle}
          </p>
          <p className="mt-2 text-sm text-white/80 max-w-sm">
            {t.heroSub}
          </p>
        </div>
      </div>

      {/* Right — form panel */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
        className="w-full md:w-[440px] flex flex-col items-center justify-center bg-surface px-8 py-12 md:px-12"
      >
        <div className="w-full max-w-xs space-y-8">
          {/* Brand */}
          <div className="flex flex-col items-start gap-2.5">
            <TabiLogo variant="icon" size={56} />
            <div>
              <div className="flex items-baseline gap-0.5">
                <span className="font-display text-3xl font-bold text-ink lowercase">tabi</span>
                <span className="font-display text-3xl font-bold text-brand-400">.</span>
              </div>
              <p className="text-ink-muted text-sm mt-1">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Auth */}
          <div className="space-y-3">
            <button
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 bg-surface border border-ink/[0.06] rounded-xl text-sm font-medium text-ink shadow-[0_1px_2px_rgba(26,23,20,0.04)] hover:border-ink/[0.12] hover:bg-surface-subtle active:scale-[0.98] transition-[background-color,box-shadow,border-color,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="w-5 h-5 rounded-full border-2 border-ink/20 border-t-ink animate-spin" />
              ) : (
                <GoogleIcon />
              )}
              <span>{loading ? t.redirecting : t.google}</span>
            </button>

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-sm text-red-500 text-center"
              >
                {error}
              </motion.p>
            )}
          </div>

          <p className="text-xs text-ink-faint text-center">
            {t.legalPrefix}{' '}
            <a href="/terminos" className="underline underline-offset-2 hover:text-ink-muted">{t.legalTerms}</a>{' '}
            {t.legalAnd}{' '}
            <a href="/privacidad" className="underline underline-offset-2 hover:text-ink-muted">{t.legalPrivacy}</a>.
          </p>
        </div>
      </motion.div>
    </main>
  )
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  )
}
