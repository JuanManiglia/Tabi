import { getPublicTemplates } from '@/lib/trips/queries'
import { UseTemplateButton } from '@/app/templates/UseTemplateButton'
import { Camera, MapPin, Clock, Compass, Sparkles, TrendingUp } from 'lucide-react'

export const dynamic = 'force-dynamic'

function getDayCount(start: string | null, end: string | null): number | null {
  if (!start || !end) return null
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

export default async function ExplorePage() {
  const templates = await getPublicTemplates()

  // Featured = first up to 3 (sort by recent or popular when we have the data)
  const featured = templates.slice(0, 3)
  const rest     = templates.slice(3)

  return (
    <div className="px-4 py-8 md:px-8 space-y-10 pb-24 md:pb-12">

      {/* Hero */}
      <header className="space-y-2">
        <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-brand-400">
          <Compass size={13} />
          Explorar
        </div>
        <h1 className="font-display text-display-md text-ink font-semibold leading-tight max-w-xl">
          Descubre viajes que inspiran
        </h1>
        <p className="text-[14px] text-ink-muted max-w-lg leading-relaxed">
          Rutas curadas por la comunidad Tabi. Clónalas, adáptalas a tus fechas y hazlas tuyas.
        </p>
      </header>

      {/* Featured */}
      {featured.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-display-xs text-ink font-semibold">Destacados</h2>
            <span className="text-[11px] text-ink-faint">{templates.length} plantillas</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {featured.map(t => (
              <TemplateCard key={t.id} t={t} variant="hero" />
            ))}
          </div>
        </section>
      )}

      {/* Photo spots — placeholder */}
      <ComingSoonSection
        icon={Camera}
        eyebrow="Pronto"
        title="Photo spots"
        description="Los mejores puntos para tomar fotos compartidos por la comunidad. Subes la tuya, ganas XP y ayudas a otros viajeros."
        accent="#22d3ee"
      />

      {/* All templates */}
      {rest.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-display-xs text-ink font-semibold">Todas las plantillas</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rest.map(t => (
              <TemplateCard key={t.id} t={t} variant="compact" />
            ))}
          </div>
        </section>
      )}

      {/* Trending — placeholder */}
      <ComingSoonSection
        icon={TrendingUp}
        eyebrow="Pronto"
        title="Tendencias"
        description="Los destinos más planeados esta temporada por la comunidad."
        accent="#fb923c"
      />

      {/* Empty state */}
      {templates.length === 0 && (
        <section className="rounded-2xl bg-surface border border-ink/[0.06] p-8 md:p-12 text-center max-w-lg mx-auto">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-400/10 mb-4">
            <Sparkles size={24} className="text-brand-400" />
          </div>
          <h3 className="font-display text-display-xs text-ink font-semibold mb-2">Sé el primero</h3>
          <p className="text-[14px] text-ink-muted mb-5">
            Aún no hay plantillas publicadas. Crea tu viaje y márcalo como público para inspirar a otros viajeros.
          </p>
          <a
            href="/trips"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-400 text-white text-[13px] font-semibold hover:bg-brand-500 transition-colors"
          >
            Crear mi viaje
          </a>
        </section>
      )}
    </div>
  )
}

// ─── Template card ────────────────────────────────────────────────────────────

type Template = Awaited<ReturnType<typeof getPublicTemplates>>[number]

function TemplateCard({ t, variant }: { t: Template; variant: 'hero' | 'compact' }) {
  const days   = getDayCount(t.start_date, t.end_date)
  const cities = t.destinations.map(d => d.city).filter(Boolean).slice(0, 3)

  return (
    <article className="bg-surface rounded-2xl border border-ink/[0.06] overflow-hidden flex flex-col group hover:border-ink/[0.12] transition-colors">
      <div className={variant === 'hero' ? 'aspect-[5/3]' : 'aspect-[16/10]'} >
        <div className="relative w-full h-full bg-surface-subtle overflow-hidden">
          {t.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={t.cover_url}
              alt={t.title}
              className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)]:group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Compass size={28} className="text-ink-faint" />
            </div>
          )}
          {days != null && (
            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface/85 backdrop-blur-sm text-[11px] font-semibold text-ink shadow-sm">
              {days} {days === 1 ? 'día' : 'días'}
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-2.5">
        <div>
          <h3 className="font-display text-[15px] font-semibold text-ink leading-tight line-clamp-2">{t.title}</h3>
          {t.template_description && (
            <p className="text-[12px] text-ink-muted mt-1 line-clamp-2 leading-snug">{t.template_description}</p>
          )}
        </div>

        {cities.length > 0 && (
          <p className="text-[11.5px] text-ink-faint flex items-center gap-1 truncate">
            <MapPin size={11} className="flex-shrink-0" />
            <span className="truncate">{cities.join(' · ')}</span>
          </p>
        )}

        <div className="mt-auto pt-1">
          <UseTemplateButton tripId={t.id} />
        </div>
      </div>
    </article>
  )
}

// ─── Coming soon section ──────────────────────────────────────────────────────

function ComingSoonSection({ icon: Icon, eyebrow, title, description, accent }: {
  icon: React.ElementType
  eyebrow: string
  title: string
  description: string
  accent: string
}) {
  return (
    <section
      className="rounded-2xl border border-ink/[0.06] overflow-hidden relative bg-surface"
      style={{
        backgroundImage: `radial-gradient(circle at 0% 0%, ${accent}10, transparent 60%)`,
      }}
    >
      <div className="px-5 py-6 md:px-8 md:py-7 flex items-start gap-4">
        <div
          className="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center"
          style={{ background: `${accent}18`, color: accent }}
        >
          <Icon size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span
              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide"
              style={{ background: `${accent}22`, color: accent }}
            >
              {eyebrow.toUpperCase()}
            </span>
          </div>
          <h3 className="font-display text-[18px] font-semibold text-ink leading-tight">{title}</h3>
          <p className="text-[13px] text-ink-muted mt-1.5 leading-relaxed max-w-lg">{description}</p>
        </div>
      </div>
    </section>
  )
}
