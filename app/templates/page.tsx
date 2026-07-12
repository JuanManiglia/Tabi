import { getPublicTemplates } from '@/lib/trips/queries'
import { resolveLocale } from '@/lib/i18n-server'
import { createClient } from '@/lib/supabase/server'
import { UseTemplateButton } from './UseTemplateButton'
import { LandingNav } from '@/components/landing/LandingNav'
import { LandingFooter } from '@/components/landing/LandingFooter'
import { MapPin, Clock, Globe2, Heart, Copy } from 'lucide-react'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

function getSeason(dateStr: string | null): string | null {
  if (!dateStr) return null
  const m = new Date(dateStr + 'T00:00:00').getMonth() + 1
  if (m >= 3 && m <= 5) return '🌸 Primavera'
  if (m >= 6 && m <= 8) return '☀️ Verano'
  if (m >= 9 && m <= 11) return '🍂 Otoño'
  return '❄️ Invierno'
}

function getDayCount(start: string | null, end: string | null): number | null {
  if (!start || !end) return null
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

export default async function TemplatesPage() {
  const locale = resolveLocale()
  // Un fallo de red/DB muestra el catálogo vacío, nunca un 500 en página pública
  const templates = await getPublicTemplates().catch(() => [])

  // Likes por plantilla (best-effort; pre-migración queda todo a 0)
  const likesById = new Map<string, number>()
  try {
    const supabase = await createClient()
    const { data } = await (supabase as any)
      .from('template_likes')
      .select('trip_id')
      .in('trip_id', templates.map(t => t.id))
    for (const row of (data ?? []) as Array<{ trip_id: string }>) {
      likesById.set(row.trip_id, (likesById.get(row.trip_id) ?? 0) + 1)
    }
  } catch { /* sin likes */ }

  return (
    <div className="min-h-screen bg-surface-muted">
      <LandingNav locale={locale} />

      <main className="max-w-5xl mx-auto px-4 py-10 md:px-8">
        {/* Hero */}
        <div className="mb-10">
          <p className="text-xs font-semibold text-brand-400 uppercase tracking-widest mb-2">Catálogo de rutas</p>
          <h1 className="font-display text-display-md text-ink font-bold mb-3">Plantillas de viaje</h1>
          <p className="text-ink-muted text-base max-w-xl">
            Rutas listas para usar creadas por agencias y viajeros expertos. Clónalas y personalízalas a tu ritmo.
          </p>
        </div>

        {templates.length === 0 ? (
          <div className="text-center py-20 text-ink-muted">
            <Globe2 size={40} className="mx-auto mb-4 text-ink-faint" />
            <p className="font-display text-lg font-semibold text-ink">Aún no hay plantillas</p>
            <p className="text-sm mt-2">Sé el primero en publicar tu ruta favorita.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {templates.map(t => (
              <article
                key={t.id}
                className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card overflow-hidden flex flex-col"
              >
                {/* Cover — enlaza al detalle indexable */}
                <Link href={`/templates/${t.id}`} className="block aspect-[16/9] bg-surface-subtle relative overflow-hidden">
                  {t.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={t.cover_url}
                      alt={t.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Globe2 size={32} className="text-ink-faint" />
                    </div>
                  )}
                </Link>

                {/* Body */}
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div>
                    <h2 className="font-display font-semibold text-ink text-base leading-snug">
                      <Link href={`/templates/${t.id}`} className="hover:text-brand-500 transition-colors">{t.title}</Link>
                    </h2>
                    {t.template_description && (
                      <p className="text-xs text-ink-muted mt-1 line-clamp-2">{t.template_description}</p>
                    )}
                  </div>

                  {(likesById.get(t.id) || ((t as any).clone_count ?? 0) > 0) ? (
                    <div className="flex items-center gap-3 text-[11px] text-ink-faint">
                      {(likesById.get(t.id) ?? 0) > 0 && (
                        <span className="flex items-center gap-1"><Heart size={11} />{likesById.get(t.id)}</span>
                      )}
                      {((t as any).clone_count ?? 0) > 0 && (
                        <span className="flex items-center gap-1"><Copy size={11} />{(t as any).clone_count} {(t as any).clone_count === 1 ? 'copia' : 'copias'}</span>
                      )}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-3 text-[11px] text-ink-muted">
                    {t.destinations.length > 0 && (
                      <span className="flex items-center gap-1">
                        <MapPin size={11} />
                        {t.destinations.map(d => d.city).filter(Boolean).join(', ')}
                      </span>
                    )}
                    {getDayCount(t.start_date, t.end_date) && (
                      <span className="flex items-center gap-1">
                        <Clock size={11} />
                        {getDayCount(t.start_date, t.end_date)} días
                      </span>
                    )}
                    {getSeason(t.start_date) && (
                      <span>{getSeason(t.start_date)}</span>
                    )}
                  </div>

                  <div className="mt-auto pt-2">
                    <UseTemplateButton tripId={t.id} />
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      <LandingFooter locale={locale} />
    </div>
  )
}
