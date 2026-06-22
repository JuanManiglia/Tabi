import Link from 'next/link'
import { TabiLogo } from '@/components/ui/TabiLogo'

export function LandingNav() {
  return (
    <header className="sticky top-0 z-50 bg-surface/80 backdrop-blur-md border-b border-ink/[0.06]">
      <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <Link href="/" aria-label="Tabi — inicio" className="flex items-center">
          <TabiLogo size="sm" />
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm text-ink-muted">
          <Link href="/templates" className="hover:text-ink transition-colors">Plantillas</Link>
          <Link href="#features" className="hover:text-ink transition-colors">Funciones</Link>
          <Link href="#how" className="hover:text-ink transition-colors">Cómo funciona</Link>
          <Link href="#instalar" className="hover:text-ink transition-colors">Instalar app</Link>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="hidden md:block text-sm font-medium text-ink-muted hover:text-ink transition-colors px-3 py-1.5"
          >
            Iniciar sesión
          </Link>
          <Link
            href="/login"
            className="bg-brand-400 hover:bg-brand-500 active:scale-[0.97] text-white text-sm font-semibold px-4 py-2 rounded-xl transition-[background-color,transform] duration-150"
          >
            Empezar gratis
          </Link>
        </div>
      </div>
    </header>
  )
}
