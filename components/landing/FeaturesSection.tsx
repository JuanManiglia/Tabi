import { Calendar, Bot, Users, Map, DollarSign, Package } from 'lucide-react'

function MiniItinerary() {
  const days = [
    { color: '#ff6b6b', bg: 'bg-brand-400/10', day: 'Día 1', city: 'Tokio', places: ['Vuelo Madrid-Tokio', 'Check-in Shinjuku'] },
    { color: '#7c6af7', bg: 'bg-violet-500/10', day: 'Día 2', city: 'Tokio', places: ['Senso-ji Temple', 'Tsukiji Market', 'Tokyo Skytree'] },
  ]

  return (
    <div className="mt-5 space-y-2 pointer-events-none select-none">
      {days.map(d => (
        <div key={d.day} className="bg-surface/80 rounded-xl border border-ink/[0.06] overflow-hidden">
          <div className="px-3 py-1.5 flex items-center gap-2 border-b border-ink/[0.04]">
            <span className={`w-2 h-2 rounded-full flex-shrink-0`} style={{ backgroundColor: d.color }} />
            <span className="text-[10px] font-bold" style={{ color: d.color }}>{d.day}</span>
            <span className="text-[10px] text-ink-faint">{d.city}</span>
            <span className="ml-auto text-[9px] text-ink-faint">{d.places.length} paradas</span>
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
      <div className="pointer-events-none absolute -top-8 -right-8 w-32 h-32 rounded-full blur-2xl opacity-40" style={{ background: iconColor.replace('text-', 'bg-') }} />
      <span className={`inline-flex items-center justify-center w-11 h-11 rounded-2xl mb-4 ${iconBg}`}>
        <Icon size={20} className={iconColor} />
      </span>
      <h3 className="font-display font-bold text-ink text-lg mb-2">{title}</h3>
      <p className="text-ink-muted text-sm leading-relaxed">{description}</p>
      {children}
    </div>
  )
}

export function FeaturesSection() {
  return (
    <section id="features" className="py-20 md:py-28 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <h2 className="font-display text-display-lg text-ink font-bold mb-4">
            Planifica sin límites
          </h2>
          <p className="text-ink-muted text-lg max-w-xl mx-auto">
            Desde el primer vuelo hasta el último restaurante. Tabi lo centraliza todo.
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
            title="Itinerario visual día a día"
            description="Arrastra y reorganiza lugares, añade tiempos, notas y vuelos. Cada día tiene su color y su línea de tiempo."
          >
            <MiniItinerary />
          </FeatureCard>

          {/* AI import */}
          <FeatureCard
            icon={Bot}
            iconBg="bg-violet-500/10"
            iconColor="text-violet-500"
            gradient="bg-gradient-to-br from-violet-500/[0.08] via-violet-400/[0.04] to-transparent"
            border="border-violet-500/[0.12]"
            title="IA desde tus emails"
            description="Pega la confirmación de tu vuelo u hotel. Tabi extrae fechas, referencias y costes al instante."
          >
            <div className="mt-4 rounded-xl bg-surface/80 border border-ink/[0.06] p-3 text-[11px] space-y-1">
              <p className="text-ink-faint font-medium">Confirmación de vuelo detectada</p>
              <p className="text-ink font-medium">IB3456 · Madrid - Tokio</p>
              <p className="text-ink-muted">15 jun · Salida 10:45</p>
            </div>
          </FeatureCard>

          {/* 3 small cards */}
          <FeatureCard
            icon={Users}
            iconBg="bg-emerald-500/10"
            iconColor="text-emerald-600"
            gradient="bg-gradient-to-br from-emerald-500/[0.08] to-transparent"
            border="border-emerald-500/[0.12]"
            title="Colaboración real"
            description="Invita por enlace. Tu grupo edita en tiempo real, sin apps extra ni registros obligatorios."
          />

          <FeatureCard
            icon={Map}
            iconBg="bg-sky-500/10"
            iconColor="text-sky-500"
            gradient="bg-gradient-to-br from-sky-500/[0.08] to-transparent"
            border="border-sky-500/[0.12]"
            title="Mapa integrado"
            description="Visualiza tu ruta por días con segmentos de transporte y tiempos de desplazamiento reales."
          />

          <FeatureCard
            icon={DollarSign}
            iconBg="bg-amber-500/10"
            iconColor="text-amber-600"
            gradient="bg-gradient-to-br from-amber-500/[0.08] to-transparent"
            border="border-amber-500/[0.12]"
            title="Presupuesto grupal"
            description="Divide gastos, escanea tickets y compara gasto real vs. presupuestado en tiempo real."
          />

          {/* Templates — full width */}
          <div className="md:col-span-3 bg-gradient-to-br from-rose-500/[0.06] via-brand-400/[0.04] to-transparent rounded-3xl p-6 border border-rose-400/[0.12] flex flex-col md:flex-row gap-6 items-start md:items-center">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-rose-400/10 flex-shrink-0">
              <Package size={20} className="text-rose-500" />
            </span>
            <div className="flex-1">
              <h3 className="font-display font-bold text-ink text-lg mb-1">Plantillas de agencias de viaje</h3>
              <p className="text-ink-muted text-sm leading-relaxed">
                Explora rutas curadas por expertos: Japón en 15 días, Costa Amalfi, Ruta 66. Clónalas con un clic y personalízalas.
              </p>
            </div>
            <a
              href="/templates"
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-ink/[0.1] text-sm font-semibold text-ink hover:bg-surface-subtle active:scale-[0.97] transition-[background-color,transform] duration-150 whitespace-nowrap"
            >
              Ver plantillas
            </a>
          </div>

        </div>
      </div>
    </section>
  )
}
