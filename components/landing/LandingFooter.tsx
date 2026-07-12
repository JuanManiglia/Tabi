import Link from 'next/link'
import { TabiLogo } from '@/components/ui/TabiLogo'
import { type Locale } from '@/lib/i18n'

const T = {
  es: {
    homeAria: 'Tabi — inicio',
    tagline: 'El planificador de viajes colaborativo que se adapta a ti. Organiza, comparte y disfruta.',
    product: 'Producto',
    features: 'Funciones',
    templates: 'Plantillas',
    how: 'Cómo funciona',
    account: 'Cuenta',
    login: 'Iniciar sesión',
    signup: 'Crear cuenta',
    legal: 'Legal',
    privacy: 'Privacidad',
    terms: 'Términos',
    madeWith: 'Hecho con ❤️ para viajeros.',
    kanji: '旅 — viaje en japonés',
  },
  en: {
    homeAria: 'Tabi — home',
    tagline: 'The collaborative trip planner that adapts to you. Plan, share and enjoy.',
    product: 'Product',
    features: 'Features',
    templates: 'Templates',
    how: 'How it works',
    account: 'Account',
    login: 'Log in',
    signup: 'Create account',
    legal: 'Legal',
    privacy: 'Privacy',
    terms: 'Terms',
    madeWith: 'Made with ❤️ for travelers.',
    kanji: '旅 — “journey” in Japanese',
  },
} as const

export function LandingFooter({ locale = 'es' }: { locale?: Locale }) {
  const t = T[locale]

  return (
    <footer className="bg-surface border-t border-ink/[0.06] py-12">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="flex flex-col md:flex-row items-start justify-between gap-8">
          <div className="space-y-3 max-w-xs">
            <Link href="/" aria-label={t.homeAria} className="inline-flex">
              <TabiLogo size="sm" />
            </Link>
            <p className="text-sm text-ink-muted leading-relaxed">
              {t.tagline}
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-8 text-sm">
            <div className="space-y-2">
              <p className="font-semibold text-ink text-xs uppercase tracking-widest">{t.product}</p>
              <Link href="/#features" className="block text-ink-muted hover:text-ink transition-colors">{t.features}</Link>
              <Link href="/templates" className="block text-ink-muted hover:text-ink transition-colors">{t.templates}</Link>
              <Link href="/#how" className="block text-ink-muted hover:text-ink transition-colors">{t.how}</Link>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-ink text-xs uppercase tracking-widest">{t.account}</p>
              <Link href="/login" className="block text-ink-muted hover:text-ink transition-colors">{t.login}</Link>
              <Link href="/login" className="block text-ink-muted hover:text-ink transition-colors">{t.signup}</Link>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-ink text-xs uppercase tracking-widest">{t.legal}</p>
              <Link href="/privacidad" className="block text-ink-muted hover:text-ink transition-colors">{t.privacy}</Link>
              <Link href="/terminos" className="block text-ink-muted hover:text-ink transition-colors">{t.terms}</Link>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-ink/[0.06] flex flex-col md:flex-row items-center justify-between gap-2 text-xs text-ink-faint">
          <span>© {new Date().getFullYear()} Tabi. {t.madeWith}</span>
          <span>{t.kanji}</span>
        </div>
      </div>
    </footer>
  )
}
