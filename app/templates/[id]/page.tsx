import { type Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, Copy, MapPin } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getTemplateById } from '@/lib/trips/queries'
import { getTripItinerary } from '@/lib/trips/places'
import { resolveLocale } from '@/lib/i18n-server'
import { LandingNav } from '@/components/landing/LandingNav'
import { LandingFooter } from '@/components/landing/LandingFooter'
import { TemplateLikeButton } from '@/components/templates/TemplateLikeButton'
import { UseTemplateButton } from '../UseTemplateButton'

// Detalle público e indexable de una plantilla — el contenido día a día en
// texto plano es el activo SEO (así crece Wanderlog). Contenido en español:
// es el mercado objetivo del catálogo hoy.

export const dynamic = 'force-dynamic'

const CATEGORY_EMOJI: Record<string, string> = {
  attraction: '🏛️', nature: '🌿', food: '🍜', hotel: '🛏️', transport: '🚉',
  event: '🎫', shopping: '🛍️', nightlife: '🌙', sport: '🏃', wellness: '💆', custom: '📍',
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const tpl = await getTemplateById(params.id)
  if (!tpl) return { title: 'Plantilla · Tabi' }
  const cities = tpl.destinations.map(d => d.city).filter(Boolean).join(', ')
  const title = `${tpl.title} — Plantilla de viaje · Tabi`
  const description = tpl.template_description
    ?? `Itinerario listo para usar${cities ? ` por ${cities}` : ''}. Clónalo gratis y personalízalo a tu ritmo con Tabi.`
  return {
    title,
    description,
    openGraph: { title, description, ...(tpl.cover_url ? { images: [{ url: tpl.cover_url }] } : {}) },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function TemplateDetailPage({ params }: { params: { id: string } }) {
  const tpl = await getTemplateById(params.id)
  if (!tpl) notFound()

  const locale = resolveLocale()
  const supabase = await createClient()
  const sbAny = supabase as any

  const [itinerary, { data: { user } }] = await Promise.all([
    getTripItinerary(tpl.id),
    supabase.auth.getUser(),
  ])

  // Likes: contador público + si el visitante con sesión ya dio like.
  let likeCount = 0
  let liked = false
  try {
    const [{ count }, mine] = await Promise.all([
      sbAny.from('template_likes').select('*', { count: 'exact', head: true }).eq('trip_id', tpl.id),
      user
        ? sbAny.from('template_likes').select('trip_id').eq('trip_id', tpl.id).eq('user_id', user.id).maybeSingle()
        : Promise.resolve({ data: null }),
    ])
    likeCount = count ?? 0
    liked = !!mine?.data
  } catch { /* pre-migración */ }

  const cloneCount = ((tpl as any).clone_count as number | undefined) ?? 0
  const allPlaces  = itinerary.flatMap(d => d.places)
  const cities     = tpl.destinations.map(d => d.city).filter(Boolean)

  return (
    <div className="min-h-screen bg-surface-muted">
      <LandingNav locale={locale} />

      <main className="max-w-3xl mx-auto px-4 md:px-8 py-8">
        <Link href="/templates" className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink transition-colors mb-4">
          <ArrowLeft size={12} />
          Todas las plantillas
        </Link>

        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <article className="bg-surface rounded-3xl border border-ink/[0.06] shadow-card overflow-hidden">
          {tpl.cover_url && (
            <div className="aspect-[21/9] bg-surface-subtle overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tpl.cover_url} alt={tpl.title} className="w-full h-full object-cover" />
            </div>
          )}
          <div className="p-6 space-y-4">
            <div>
              <h1 className="font-display text-2xl md:text-3xl font-bold text-ink leading-tight">{tpl.title}</h1>
              {tpl.template_description && (
                <p className="text-ink-muted text-sm mt-2 leading-relaxed">{tpl.template_description}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
              {cities.length > 0 && (
                <span className="flex items-center gap-1"><MapPin size={12} />{cities.join(' · ')}</span>
              )}
              <span className="flex items-center gap-1"><CalendarDays size={12} />{itinerary.length} días · {allPlaces.length} lugares</span>
              {cloneCount > 0 && (
                <span className="flex items-center gap-1 font-semibold text-ink">
                  <Copy size={12} />Copiada {cloneCount} {cloneCount === 1 ? 'vez' : 'veces'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <div className="flex-1">
                <UseTemplateButton tripId={tpl.id} />
              </div>
              <TemplateLikeButton tripId={tpl.id} initialCount={likeCount} initialLiked={liked} />
            </div>
          </div>
        </article>

        {/* ── Día a día (contenido indexable) ──────────────────────────── */}
        <section className="mt-8 space-y-4">
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-ink-faint px-1">Qué incluye este itinerario</h2>
          {itinerary.map(day => (
            <div key={day.id} className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5">
              <h3 className="text-sm font-bold text-ink">
                Día {day.day_number}
                {day.title && <span className="font-normal italic text-ink-muted"> — {day.title}</span>}
              </h3>
              {day.places.length === 0 ? (
                <p className="text-xs text-ink-faint italic mt-2">Día libre</p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {day.places.map(p => (
                    <li key={p.id} className="flex items-start gap-2 text-[13px] text-ink-muted leading-snug">
                      <span aria-hidden="true">{CATEGORY_EMOJI[p.category] ?? '📍'}</span>
                      <span>
                        <span className="font-medium text-ink">{p.title}</span>
                        {p.address && <span className="text-ink-faint"> · {p.address.split(',')[0]}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>

        {/* ── CTA final ────────────────────────────────────────────────── */}
        <div className="mt-10 text-center bg-surface rounded-3xl border border-ink/[0.06] shadow-card p-8">
          <p className="font-display text-lg font-semibold text-ink">Hazla tuya en un clic</p>
          <p className="text-sm text-ink-muted mt-1 mb-5 text-balance">
            Se copia a tu cuenta con todos los días y lugares — cambia, quita y añade lo que quieras.
          </p>
          <div className="max-w-xs mx-auto">
            <UseTemplateButton tripId={tpl.id} />
          </div>
        </div>
      </main>

      <LandingFooter locale={locale} />
    </div>
  )
}
