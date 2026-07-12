'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { TabiLogo } from '@/components/ui/TabiLogo'
import { type Locale } from '@/lib/i18n'
import { LangSwitcher } from './LangSwitcher'

// Absolute (/#...) so the anchors work from any page (e.g. /templates), not
// just the landing where the sections live.
const T = {
  es: {
    links: [
      { href: '/templates', label: 'Plantillas' },
      { href: '/#features', label: 'Funciones' },
      { href: '/#how', label: 'Cómo funciona' },
      { href: '/#instalar', label: 'Instalar app' },
    ],
    login: 'Iniciar sesión',
    cta: 'Empezar gratis',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
  },
  en: {
    links: [
      { href: '/templates', label: 'Templates' },
      { href: '/#features', label: 'Features' },
      { href: '/#how', label: 'How it works' },
      { href: '/#instalar', label: 'Get the app' },
    ],
    login: 'Log in',
    cta: 'Start for free',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
  },
} as const

export function LandingNav({ locale = 'es' }: { locale?: Locale }) {
  const [open, setOpen] = useState(false)
  const t = T[locale]

  return (
    <header className="sticky top-0 z-50 bg-surface/80 backdrop-blur-md border-b border-ink/[0.06]">
      <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <Link href="/" aria-label="Tabi" className="flex items-center">
          <TabiLogo size="sm" />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm text-ink-muted">
          {t.links.map(l => (
            <Link key={l.href} href={l.href} className="hover:text-ink transition-colors">{l.label}</Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden md:block">
            <LangSwitcher locale={locale} />
          </div>
          <Link
            href="/login"
            className="hidden md:block text-sm font-medium text-ink-muted hover:text-ink transition-colors px-3 py-1.5"
          >
            {t.login}
          </Link>
          <Link
            href="/login"
            className="bg-brand-400 hover:bg-brand-500 active:scale-[0.97] text-white text-sm font-semibold px-4 py-2 rounded-xl transition-[background-color,transform] duration-150"
          >
            {t.cta}
          </Link>

          {/* Mobile menu toggle */}
          <button
            onClick={() => setOpen(v => !v)}
            className="md:hidden p-2 -mr-2 text-ink-muted hover:text-ink transition-colors"
            aria-label={open ? t.closeMenu : t.openMenu}
            aria-expanded={open}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile menu panel */}
      {open && (
        <nav className="md:hidden border-t border-ink/[0.06] bg-surface px-4 py-2">
          {t.links.map(l => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block py-2.5 text-[15px] text-ink-muted hover:text-ink transition-colors"
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="block py-2.5 text-[15px] font-medium text-ink hover:text-brand-500 transition-colors border-t border-ink/[0.06] mt-1"
          >
            {t.login}
          </Link>
          <div className="py-2.5 border-t border-ink/[0.06] mt-1">
            <LangSwitcher locale={locale} />
          </div>
        </nav>
      )}
    </header>
  )
}
