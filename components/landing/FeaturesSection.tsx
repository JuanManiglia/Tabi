import { Calendar, Bot, Users, Map, DollarSign, Package } from 'lucide-react'
import { type Locale } from '@/lib/i18n'

const T = {
  es: {
    heading: 'Planifica sin límites',
    sub: 'Desde el primer vuelo hasta el último restaurante. Tabi lo centraliza todo.',
    days: [
      { day: 'Día 1', city: 'Tokio', places: ['Vuelo Madrid-Tokio', 'Check-in Shinjuku'] },
      { day: 'Día 2', city: 'Tokio', places: ['Senso-ji Temple', 'Tsukiji Market', 'Tokyo Skytree'] },
    ],
    stops: 'paradas',
    itineraryTitle: 'Itinerario visual día a día',
    itineraryDesc: 'Arrastra y reorganiza lugares, añade tiempos, notas y vuelos. Cada día tiene su color y su línea de tiempo.',
    aiTitle: 'IA desde tus emails',
    aiDesc: 'Pega la confirmación de tu vuelo u hotel. Tabi extrae fechas, referencias y costes al instante.',
    aiMockLabel: 'Confirmación de vuelo detectada',
    aiMockFlight: 'IB3456 · Madrid - Tokio',
    aiMockTime: '15 jun · Salida 10:45',
    collabTitle: 'Colaboración real',
    collabDesc: 'Invita por enlace. Tu grupo edita en tiempo real, sin apps extra ni registros obligatorios.',
    mapTitle: 'Mapa integrado',
    mapDesc: 'Visualiza tu ruta por días con segmentos de transporte y tiempos de desplazamiento reales.',
    budgetTitle: 'Presupuesto grupal',
    budgetDesc: 'Divide gastos, escanea tickets y compara gasto real vs. presupuestado en tiempo real.',
    templatesTitle: 'Plantillas de agencias de viaje',
    templatesDesc: 'Explora rutas curadas por expertos: Japón en 15 días, Costa Amalfi, Ruta 66. Clónalas con un clic y personalízalas.',
    templatesCta: 'Ver plantillas',
  },
  en: {
    heading: 'Plan without limits',
    sub: 'From the first flight to the last restaurant. Tabi keeps it all in one place.',
    days: [
      { day: 'Day 1', city: 'Tokyo', places: ['Flight Madrid–Tokyo', 'Check-in Shinjuku'] },
      { day: 'Day 2', city: 'Tokyo', places: ['Senso-ji Temple', 'Tsukiji Market', 'Tokyo Skytree'] },
    ],
    stops: 'stops',
    itineraryTitle: 'Visual day-by-day itinerary',
    itineraryDesc: 'Drag and reorder places, add times, notes and flights. Every day gets its own color and timeline.',
    aiTitle: 'AI from your emails',
    aiDesc: 'Paste your flight or hotel confirmation. Tabi extracts dates, references and costs instantly.',
    aiMockLabel: 'Flight confirmation detected',
    aiMockFlight: 'IB3456 · Madrid - Tokyo',
    aiMockTime: 'Jun 15 · Departs 10:45',
    collabTitle: 'Real collaboration',
    collabDesc: 'Invite with a link. Your group edits in real time — no extra apps, no forced sign-ups.',
    mapTitle: 'Built-in map',
    mapDesc: 'See your route day by day, with transport segments and real travel times.',
    budgetTitle: 'Group budget',
    budgetDesc: 'Split expenses, scan receipts and compare actual vs. planned spending in real time.',
    templatesTitle: 'Travel agency templates',
    templatesDesc: 'Explore expert-curated routes: Japan in 15 days, the Amalfi Coast, Route 66. Clone them in one click and make them yours.',
    templatesCta: 'Browse templates',
  },
} as const

const DAY_STYLES = [
  { color: '#ff6b6b', bg: 'bg-brand-400/10' },
  { color: '#7c6af7', bg: 'bg-violet-500/10' },
]

function MiniItinerary({ locale = 'es' }: { locale?: Locale }) {
  const t = T[locale]
  const days = t.days.map((d, i) => ({ ...DAY_STYLES[i], ...d }))

  return (
    <div className="mt-5 space-y-2 pointer-events-none select-none">
      {days.map(d => (
        <div key={d.day} className="bg-surface/80 rounded-xl border border-ink/[0.06] overflow-hidden">
          <div className="px-3 py-1.5 flex items-center gap-2 border-b border-ink/[0.04]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0`} style={{ backgroundColor: d.color }} />
            <span className="text-[10px] font-bold" style={{ color: d.color }}>{d.day}</span>
            <span className="text-[10px] text-ink-faint">{d.city}</span>
            <span className="ml-auto text-[9px] text-ink-faint">{d.places.length} {t.stops}</span>
          </div>
          <div className="px-3 py-1.5 space-y-0.5">
            {d.places.map(p => (
              <p key={p} className="text-[10px] text-ink-muted">{p}</p>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

interface FeatureCardProps {
  icon: React.ElementType
  iconBg: string
  iconColor: string
  gradient: string
  border: string
  title: string
  description: string
  children?: React.ReactNode
  className?: string
}

function FeatureCard({ icon: Icon, iconBg, iconColor, gradient, border, title, description, children, className }: FeatureCardProps) {
  return (
    <div className={`rounded-3xl p-6 border relative overflow-hidden ${gradient} ${border} ${className ?? ''}`}>
      <span className={`inline-flex items-center justify-center w-11 h-11 rounded-2xl mb-4 ${iconBg}`}>
        <Icon size={20} className={iconColor} />
      </span>
      <h3 className="font-display font-bold text-ink text-lg mb-2">{title}</h3>
      <p className="text-ink-muted text-sm leading-relaxed">{description}</p>
      {children}
    </div>
  )
}

export function FeaturesSection({ locale = 'es' }: { locale?: Locale }) {
  const t = T[locale]

  return (
    <section id="features" className="py-20 md:py-28 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <h2 className="font-display text-display-lg text-ink font-bold mb-4">
            {t.heading}
          </h2>
          <p className="text-ink-muted text-lg max-w-xl mx-auto">
            {t.sub}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* Itinerary — large */}
          <FeatureCard
            className="md:col-span-2"
            icon={Calendar}
            iconBg="bg-brand-400/15"
            iconColor="text-brand-400"
            gradient="bg-gradient-to-br from-brand-400/[0.08] via-brand-300/[0.04] to-transparent"
            border="border-brand-400/[0.14]"
            title={t.itineraryTitle}
            description={t.itineraryDesc}
          >
            <MiniItinerary locale={locale} />
          </FeatureCard>

          {/* AI import */}
          <FeatureCard
            icon={Bot}
            iconBg="bg-violet-500/10"
            iconColor="text-violet-500"
            gradient="bg-gradient-to-br from-violet-500/[0.08] via-violet-400/[0.04] to-transparent"
            border="border-violet-500/[0.12]"
            title={t.aiTitle}
            description={t.aiDesc}
          >
            <div className="mt-4 rounded-xl bg-surface/80 border border-ink/[0.06] p-3 text-[11px] space-y-1">
              <p className="text-ink-faint font-medium">{t.aiMockLabel}</p>
              <p className="text-ink font-medium">{t.aiMockFlight}</p>
              <p className="text-ink-muted">{t.aiMockTime}</p>
            </div>
          </FeatureCard>

          {/* 3 small cards */}
          <FeatureCard
            icon={Users}
            iconBg="bg-emerald-500/10"
            iconColor="text-emerald-600"
            gradient="bg-gradient-to-br from-emerald-500/[0.08] to-transparent"
            border="border-emerald-500/[0.12]"
            title={t.collabTitle}
            description={t.collabDesc}
          />

          <FeatureCard
            icon={Map}
            iconBg="bg-sky-500/10"
            iconColor="text-sky-500"
            gradient="bg-gradient-to-br from-sky-500/[0.08] to-transparent"
            border="border-sky-500/[0.12]"
            title={t.mapTitle}
            description={t.mapDesc}
          />

          <FeatureCard
            icon={DollarSign}
            iconBg="bg-amber-500/10"
            iconColor="text-amber-600"
            gradient="bg-gradient-to-br from-amber-500/[0.08] to-transparent"
            border="border-amber-500/[0.12]"
            title={t.budgetTitle}
            description={t.budgetDesc}
          />

          {/* Templates — full width */}
          <div className="md:col-span-3 bg-gradient-to-br from-rose-500/[0.06] via-brand-400/[0.04] to-transparent rounded-3xl p-6 border border-rose-400/[0.12] flex flex-col md:flex-row gap-6 items-start md:items-center">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-rose-400/10 flex-shrink-0">
              <Package size={20} className="text-rose-500" />
            </span>
            <div className="flex-1">
              <h3 className="font-display font-bold text-ink text-lg mb-1">{t.templatesTitle}</h3>
              <p className="text-ink-muted text-sm leading-relaxed">
                {t.templatesDesc}
              </p>
            </div>
            <a
              href="/templates"
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-ink/[0.1] text-sm font-semibold text-ink hover:bg-surface-subtle active:scale-[0.97] transition-[background-color,transform] duration-150 whitespace-nowrap"
            >
              {t.templatesCta}
            </a>
          </div>

        </div>
      </div>
    </section>
  )
}
