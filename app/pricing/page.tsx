import Link from 'next/link'
import { Check, Sparkles, Compass, Briefcase, Zap, Mail } from 'lucide-react'
import { LandingNav } from '@/components/landing/LandingNav'
import { LandingFooter } from '@/components/landing/LandingFooter'
import { TIER_META, TIERS, type Tier } from '@/lib/subscriptions/tiers'
import { cn } from '@/lib/utils'

export const metadata = {
  title: 'Precios — Tabi',
  description: 'Planes Free, Pro y Agencias. Pago mensual o anual.',
}

const TIER_FEATURES: Record<Tier, { label: string; included: boolean; bold?: boolean }[]> = {
  free: [
    { label: 'Hasta 2 viajes activos',                included: true },
    { label: '15 lugares por viaje',                  included: true },
    { label: 'Hasta 50 lugares con opt-in a Explorar', included: true },
    { label: 'Mapa con tu itinerario',                included: true },
    { label: 'Colaboradores',                         included: false },
    { label: 'Sugerencias con IA',                    included: false },
    { label: 'Direcciones "Cómo llegar"',             included: false },
    { label: '100 cargas de mapa al mes',             included: true },
  ],
  pro: [
    { label: 'Viajes y lugares ilimitados',           included: true, bold: true },
    { label: 'Colaboradores ilimitados',              included: true },
    { label: 'Sugerencias con IA',                    included: true, bold: true },
    { label: 'Direcciones "Cómo llegar" sin cuota',   included: true, bold: true },
    { label: 'Detalles de transporte público',        included: true },
    { label: 'Lista de deseos ilimitada',             included: true },
    { label: '5.000 cargas de mapa al mes',           included: true },
    { label: 'Soporte prioritario',                   included: true },
  ],
  agency: [
    { label: 'Todo lo de Pro',                        included: true, bold: true },
    { label: 'Publicar plantillas en Explorar',       included: true, bold: true },
    { label: 'Branding propio en plantillas',         included: true, bold: true },
    { label: '5 usuarios incluidos',                  included: true },
    { label: 'Usuarios adicionales: 9€/mes',          included: true },
    { label: '50.000 cargas de mapa al mes',          included: true },
    { label: 'Acceso anticipado a nuevas features',   included: true },
    { label: 'Soporte por email dedicado',            included: true },
  ],
}

const TIER_ICON: Record<Tier, React.ElementType> = {
  free: Compass,
  pro: Sparkles,
  agency: Briefcase,
}

const TIERS_ORDER: Tier[] = ['free', 'pro', 'agency']

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-surface-muted">
      <LandingNav />

      <main className="max-w-6xl mx-auto px-4 py-12 md:px-8 md:py-16">
        {/* Hero */}
        <header className="text-center mb-12 md:mb-16">
          <p className="text-[12px] font-medium text-brand-400 mb-3">Precios</p>
          <h1 className="font-display text-display-lg md:text-display-xl text-ink font-semibold leading-tight mb-4">
            Un plan para cada tipo de viajero
          </h1>
          <p className="text-[15px] text-ink-muted max-w-xl mx-auto leading-relaxed">
            Empieza gratis. Sube a Pro cuando uses Tabi en serio. Agencias tienen su propio camino.
          </p>
        </header>

        {/* Tier cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6 mb-12">
          {TIERS_ORDER.map(tierId => {
            const meta  = TIER_META[tierId]
            const feats = TIER_FEATURES[tierId]
            const Icon  = TIER_ICON[tierId]
            const isHighlight = meta.highlight

            return (
              <article
                key={tierId}
                className={cn(
                  'relative rounded-2xl border bg-surface p-6 md:p-7 flex flex-col gap-5',
                  isHighlight
                    ? 'border-brand-400 shadow-floating md:scale-[1.02]'
                    : 'border-ink/[0.08] shadow-card',
                )}
              >
                {isHighlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-400 text-white text-[10.5px] font-bold uppercase tracking-wide">
                    Más popular
                  </span>
                )}

                <div>
                  <div className={cn(
                    'inline-flex items-center justify-center w-10 h-10 rounded-xl mb-3',
                    isHighlight ? 'bg-brand-400/[0.12] text-brand-400' : 'bg-ink/[0.06] text-ink-muted',
                  )}>
                    <Icon size={18} />
                  </div>
                  <h2 className="font-display text-[22px] font-semibold text-ink">{meta.name}</h2>
                  <p className="text-[12.5px] text-ink-muted mt-1 leading-snug">{meta.blurb}</p>
                </div>

                <div className="flex items-baseline gap-1.5">
                  {meta.priceMonthly === 0 ? (
                    <span className="font-display text-[36px] font-semibold text-ink">Gratis</span>
                  ) : (
                    <>
                      <span className="font-display text-[36px] font-semibold text-ink">
                        €{meta.priceMonthly.toString().replace('.', ',')}
                      </span>
                      <span className="text-[13px] text-ink-faint">/mes</span>
                    </>
                  )}
                </div>
                {meta.priceYearly != null && meta.priceMonthly > 0 && (
                  <p className="text-[11.5px] text-ink-faint -mt-3">
                    o €{meta.priceYearly}/año (ahorras €{Math.round(meta.priceMonthly * 12 - meta.priceYearly)})
                  </p>
                )}

                <ul className="space-y-2.5 flex-1">
                  {feats.map((f, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-[13px]">
                      <span className={cn(
                        'flex-shrink-0 mt-[3px] w-4 h-4 rounded-full flex items-center justify-center',
                        f.included ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-ink/[0.05] text-ink-faint',
                      )}>
                        <Check size={10} strokeWidth={3} />
                      </span>
                      <span className={cn(
                        f.included ? 'text-ink' : 'text-ink-faint line-through',
                        f.bold && 'font-medium',
                      )}>
                        {f.label}
                      </span>
                    </li>
                  ))}
                </ul>

                {tierId === 'free' ? (
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-ink/[0.06] text-ink text-[13px] font-semibold hover:bg-ink/[0.10] transition-colors"
                  >
                    {meta.cta}
                  </Link>
                ) : tierId === 'agency' ? (
                  <a
                    href="mailto:juanmaniglia1989@gmail.com?subject=Tabi%20Agencias"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-ink text-surface text-[13px] font-semibold hover:bg-ink/85 transition-colors"
                  >
                    <Mail size={13} />
                    Contactar
                  </a>
                ) : (
                  <button
                    disabled
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-400 text-white text-[13px] font-semibold opacity-90 cursor-not-allowed"
                    title="Pagos disponibles pronto. Mientras tanto, desbloquea Pro temporal completando logros."
                  >
                    <Zap size={13} />
                    Próximamente
                  </button>
                )}
              </article>
            )
          })}
        </div>

        {/* Pro temporal callout */}
        <section className="rounded-2xl border border-ink/[0.08] bg-surface p-6 md:p-8 max-w-3xl mx-auto">
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-11 h-11 rounded-xl bg-brand-400/[0.12] flex items-center justify-center text-brand-400">
              <Sparkles size={20} />
            </div>
            <div>
              <h3 className="font-display text-[18px] font-semibold text-ink mb-1.5">Desbloquea Pro gratis con logros</h3>
              <p className="text-[13px] text-ink-muted leading-relaxed mb-3">
                Cada vez que consigues un badge o subes de nivel, ganas días de Pro automáticamente.
                Añade lugares, completa viajes, comparte tu primera ruta — todo cuenta. No hace falta tarjeta.
              </p>
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-400 hover:text-brand-500 transition-colors"
              >
                Ver mis logros
                <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </section>

        {/* FAQ-lite */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-12 max-w-4xl mx-auto">
          <Faq q="¿Puedo cambiar de plan en cualquier momento?" a="Sí. Subes a Pro cuando quieras y bajas si lo necesitas. Pago mensual, sin permanencia." />
          <Faq q="¿Qué pasa si supero mi cuota de cargas de mapa?" a="Te avisamos con tiempo. Las cargas que ya hayas hecho se conservan, solo se pausan las nuevas hasta el día 1 del mes siguiente." />
          <Faq q="¿El precio incluye IVA?" a="Los precios mostrados no incluyen IVA. Se añade en checkout según tu país de residencia." />
          <Faq q="¿Funciona para mi agencia?" a="El plan Agencias incluye 5 usuarios y branding. Para equipos más grandes, escríbenos y armamos algo a medida." />
        </section>
      </main>

      <LandingFooter />
    </div>
  )
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] p-5">
      <p className="font-medium text-ink text-[14px] leading-snug mb-1.5">{q}</p>
      <p className="text-[12.5px] text-ink-muted leading-relaxed">{a}</p>
    </div>
  )
}
