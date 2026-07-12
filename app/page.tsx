import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Suspense } from 'react'
import { Mail, Users, Map, BadgeCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { resolveLocale } from '@/lib/i18n-server'
import { LandingNav } from '@/components/landing/LandingNav'
import { AppMockup } from '@/components/landing/AppMockup'
import { FeaturesSection } from '@/components/landing/FeaturesSection'
import { HowItWorksSection } from '@/components/landing/HowItWorksSection'
import { TemplatesPreview } from '@/components/landing/TemplatesPreview'
import { LandingFooter } from '@/components/landing/LandingFooter'
import { TestimonialsSection } from '@/components/landing/TestimonialsSection'
import { InstallSection } from '@/components/landing/InstallSection'

const T = {
  es: {
    badge: 'Colaborativo · Gratuito · Sin instalación',
    h1a: 'Planifica tu viaje',
    h1b: 'perfecto',
    h1c: 'en equipo',
    sub: 'Itinerarios día a día, mapas interactivos, gestión de presupuesto y colaboración en tiempo real. Todo lo que necesitas para organizar el viaje de tu vida.',
    ctaStart: 'Empezar gratis',
    ctaTemplates: 'Ver plantillas',
    stats: [
      { value: 'Gratis', label: 'Para siempre' },
      { value: 'Sin límite', label: 'De viajes' },
      { value: 'Real time', label: 'Colaboración' },
    ],
    proof: ['Vuelos y hoteles desde email', 'Colaboración en tiempo real', 'Google Maps integrado', '100% gratuito para siempre'],
    finalH2a: 'Tu próximo viaje',
    finalH2b: 'te está esperando',
    finalSub: 'Crea tu cuenta gratis, sin tarjeta de crédito. Empieza a planificar en menos de 2 minutos.',
    finalCta: 'Crear cuenta gratis',
    finalNote: 'Sin tarjeta · Sin instalación · Sin límite de viajes',
  },
  en: {
    badge: 'Collaborative · Free · No install needed',
    h1a: 'Plan your',
    h1b: 'perfect trip',
    h1c: 'together',
    sub: 'Day-by-day itineraries, interactive maps, budget tracking and real-time collaboration. Everything you need to plan the trip of a lifetime.',
    ctaStart: 'Start for free',
    ctaTemplates: 'Browse templates',
    stats: [
      { value: 'Free', label: 'Forever' },
      { value: 'Unlimited', label: 'Trips' },
      { value: 'Real time', label: 'Collaboration' },
    ],
    proof: ['Flights & hotels from email', 'Real-time collaboration', 'Google Maps built in', '100% free forever'],
    finalH2a: 'Your next trip',
    finalH2b: 'is waiting for you',
    finalSub: 'Create your free account — no credit card. Start planning in under 2 minutes.',
    finalCta: 'Create free account',
    finalNote: 'No card · No install · Unlimited trips',
  },
} as const

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) redirect('/trips')

  const locale = resolveLocale()
  const t = T[locale]
  const proofIcons = [Mail, Users, Map, BadgeCheck]

  return (
    <div className="min-h-screen bg-surface-muted text-ink">
      <LandingNav locale={locale} />

      {/* Hero */}
      <section className="relative overflow-hidden bg-surface py-16 md:py-24">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-brand-400/[0.06] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 w-[400px] h-[400px] rounded-full bg-brand-300/[0.05] blur-3xl" />

        <div className="max-w-6xl mx-auto px-4 md:px-8 relative">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-14 items-center">
            {/* Copy */}
            <div className="space-y-7">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-400/10 text-brand-500 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
                {t.badge}
              </div>

              <h1 className="font-display text-display-xl md:text-display-2xl text-ink font-bold leading-[1.08] tracking-tight">
                {t.h1a}{' '}
                <span className="text-brand-400">{t.h1b}</span>
                <br />{t.h1c}
              </h1>

              <p className="text-ink-muted text-lg leading-relaxed max-w-lg">
                {t.sub}
              </p>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 bg-brand-400 hover:bg-brand-500 active:scale-[0.97] text-white font-semibold px-6 py-3 rounded-2xl text-base transition-[background-color,box-shadow,transform] duration-150 shadow-floating hover:shadow-[0_4px_20px_rgba(255,107,107,0.5)]"
                >
                  {t.ctaStart}
                  <span aria-hidden="true">→</span>
                </Link>
                <Link
                  href="/templates"
                  className="inline-flex items-center gap-2 bg-surface border border-ink/[0.12] text-ink font-semibold px-6 py-3 rounded-2xl text-base hover:bg-surface-subtle active:scale-[0.97] transition-[background-color,transform] duration-150"
                >
                  {t.ctaTemplates}
                </Link>
              </div>

              <div className="flex items-center gap-6 pt-2">
                {t.stats.map((s, i) => (
                  <span key={s.label} className="contents">
                    {i > 0 && <span className="w-px h-8 bg-ink/[0.08]" />}
                    <Stat value={s.value} label={s.label} />
                  </span>
                ))}
              </div>
            </div>

            {/* Mockup */}
            <div className="lg:pl-8">
              <AppMockup />
            </div>
          </div>
        </div>
      </section>

      {/* Social proof bar */}
      <div className="bg-surface-subtle py-5 border-y border-ink/[0.05]">
        <div className="max-w-6xl mx-auto px-4 md:px-8">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
            {t.proof.map((label, i) => {
              const Icon = proofIcons[i]
              return (
                <span key={label} className="flex items-center gap-1.5 text-[11px] text-ink-faint font-medium">
                  <Icon size={12} className="flex-shrink-0" strokeWidth={1.75} />
                  {label}
                </span>
              )
            })}
          </div>
        </div>
      </div>

      <FeaturesSection locale={locale} />
      <HowItWorksSection locale={locale} />
      <TestimonialsSection locale={locale} />

      {/* Templates — async, silently skips if no templates yet */}
      <Suspense fallback={null}>
        <TemplatesPreview locale={locale} />
      </Suspense>

      {/* Install / download the app */}
      <InstallSection locale={locale} />

      {/* Final CTA */}
      <section className="py-20 md:py-28 relative overflow-hidden bg-surface">
        {/* Decorative gradient background */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-brand-400/[0.06] via-transparent to-violet-500/[0.04]" />
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full bg-brand-400/[0.08] blur-3xl" />

        <div className="max-w-2xl mx-auto px-4 md:px-8 text-center relative">
          <h2 className="font-display text-display-lg md:text-display-xl text-ink font-bold mb-5">
            {t.finalH2a}<br />{t.finalH2b}
          </h2>
          <p className="text-ink-muted text-lg mb-8 max-w-md mx-auto">
            {t.finalSub}
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 bg-brand-400 hover:bg-brand-500 active:scale-[0.97] text-white font-semibold px-8 py-4 rounded-2xl text-lg transition-[background-color,box-shadow,transform] duration-150 shadow-floating hover:shadow-[0_4px_28px_rgba(255,107,107,0.5)]"
          >
            {t.finalCta}
            <span aria-hidden="true">→</span>
          </Link>
          <p className="mt-4 text-xs text-ink-faint">{t.finalNote}</p>
        </div>
      </section>

      <LandingFooter locale={locale} />
    </div>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <p className="font-display font-bold text-xl text-ink">{value}</p>
      <p className="text-xs text-ink-muted">{label}</p>
    </div>
  )
}
