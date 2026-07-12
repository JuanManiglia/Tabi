import Link from 'next/link'
import { MapPin, Clock, Globe2, ArrowRight } from 'lucide-react'
import { getPublicTemplates } from '@/lib/trips/queries'
import { type Locale } from '@/lib/i18n'

const T = {
  es: {
    kicker: 'Para agencias y viajeros',
    heading: 'Rutas listas para usar',
    seeAll: 'Ver todas',
    days: 'días',
    useTemplate: 'Usar plantilla',
    seeAllMobile: 'Ver todas las plantillas →',
  },
  en: {
    kicker: 'For agencies and travelers',
    heading: 'Ready-to-go routes',
    seeAll: 'See all',
    days: 'days',
    useTemplate: 'Use template',
    seeAllMobile: 'See all templates →',
  },
} as const

function getDayCount(start: string | null, end: string | null): number | null {
  if (!start || !end) return null
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

function getSeason(dateStr: string | null): string | null {
  if (!dateStr) return null
  const m = new Date(dateStr + 'T00:00:00').getMonth() + 1
  if (m >= 3 && m <= 5) return '🌸 Primavera'
  if (m >= 6 && m <= 8) return '☀️ Verano'
  if (m >= 9 && m <= 11) return '🍂 Otoño'
  return '❄️ Invierno'
}

export async function TemplatesPreview({ locale = 'es' }: { locale?: Locale }) {
  let templates = []
  try {
    const all = await getPublicTemplates()
    templates = all.slice(0, 3)
  } catch {
    return null
  }

  if (templates.length === 0) return null

  const t = T[locale]

  return (
    <section className="py-20 md:py-28 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="flex items-end justify-between mb-10">
          <div>
            <p className="text-xs font-semibold text-brand-400 uppercase tracking-widest mb-3">{t.kicker}</p>
            <h2 className="font-display text-display-lg text-ink font-bold">{t.heading}</h2>
          </div>
          <Link
            href="/templates"
            className="hidden md:flex items-center gap-1.5 text-sm font-semibold text-brand-400 hover:text-brand-500 transition-colors"
          >
            {t.seeAll} <ArrowRight size={14} />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {templates.map(tpl => (
            <article key={tpl.id} className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card overflow-hidden group">
              <div className="aspect-[16/9] bg-surface-subtle overflow-hidden">
                {tpl.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={tpl.cover_url} alt={tpl.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Globe2 size={28} className="text-ink-faint" />
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="font-display font-semibold text-ink text-base leading-snug mb-2">{tpl.title}</h3>
                <div className="flex flex-wrap gap-3 text-[11px] text-ink-muted mb-3">
                  {tpl.destinations.length > 0 && (
                    <span className="flex items-center gap-1">
                      <MapPin size={10} />{tpl.destinations.map(d => d.city).filter(Boolean).join(', ')}
                    </span>
                  )}
                  {getDayCount(tpl.start_date, tpl.end_date) && (
                    <span className="flex items-center gap-1">
                      <Clock size={10} />{getDayCount(tpl.start_date, tpl.end_date)} {t.days}
                    </span>
                  )}
                  {getSeason(tpl.start_date) && (
                    <span>{getSeason(tpl.start_date)}</span>
                  )}
                </div>
                <Link
                  href="/login"
                  className="block text-center w-full py-1.5 text-xs font-semibold rounded-xl bg-brand-400/10 text-brand-500 hover:bg-brand-400 hover:text-white transition-colors"
                >
                  {t.useTemplate}
                </Link>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-8 text-center md:hidden">
          <Link href="/templates" className="text-sm font-semibold text-brand-400 hover:text-brand-500 transition-colors">
            {t.seeAllMobile}
          </Link>
        </div>
      </div>
    </section>
  )
}
