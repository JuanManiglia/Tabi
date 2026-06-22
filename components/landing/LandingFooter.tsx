import Link from 'next/link'
import { TabiLogo } from '@/components/ui/TabiLogo'

export function LandingFooter() {
  return (
    <footer className="bg-surface border-t border-ink/[0.06] py-12">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="flex flex-col md:flex-row items-start justify-between gap-8">
          <div className="space-y-3 max-w-xs">
            <Link href="/" aria-label="Tabi — inicio" className="inline-flex">
              <TabiLogo size="sm" />
            </Link>
            <p className="text-sm text-ink-muted leading-relaxed">
              El planificador de viajes colaborativo que se adapta a ti. Organiza, comparte y disfruta.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-8 text-sm">
            <div className="space-y-2">
              <p className="font-semibold text-ink text-xs uppercase tracking-widest">Producto</p>
              <Link href="/#features" className="block text-ink-muted hover:text-ink transition-colors">Funciones</Link>
              <Link href="/templates" className="block text-ink-muted hover:text-ink transition-colors">Plantillas</Link>
              <Link href="/#how" className="block text-ink-muted hover:text-ink transition-colors">Cómo funciona</Link>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-ink text-xs uppercase tracking-widest">Cuenta</p>
              <Link href="/login" className="block text-ink-muted hover:text-ink transition-colors">Iniciar sesión</Link>
              <Link href="/login" className="block text-ink-muted hover:text-ink transition-colors">Crear cuenta</Link>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-ink text-xs uppercase tracking-widest">Legal</p>
              <Link href="/privacidad" className="block text-ink-muted hover:text-ink transition-colors">Privacidad</Link>
              <Link href="/terminos" className="block text-ink-muted hover:text-ink transition-colors">Términos</Link>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-ink/[0.06] flex flex-col md:flex-row items-center justify-between gap-2 text-xs text-ink-faint">
          <span>© {new Date().getFullYear()} Tabi. Hecho con ❤️ para viajeros.</span>
          <span>旅 — viaje en japonés</span>
        </div>
      </div>
    </footer>
  )
}
