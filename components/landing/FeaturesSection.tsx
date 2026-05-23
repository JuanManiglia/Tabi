
// Mini itinerary preview inside the large feature card
function MiniItinerary() {
  return (
    <div className="mt-5 space-y-2 pointer-events-none select-none">
      {[
        { color: '#ff6b6b', day: 'Día 1', city: 'Tokio', places: ['✈️ Vuelo Madrid–Tokio', '🏨 Check-in Shinjuku'] },
        { color: '#7c6af7', day: 'Día 2', city: 'Tokio', places: ['⛩️ Senso-ji Temple', '🍣 Tsukiji Market', '🗼 Tokyo Skytree'] },
      ].map(d => (
        <div key={d.day} className="bg-surface rounded-xl border border-ink/[0.06] overflow-hidden">
          <div className="px-3 py-1.5 flex items-center gap-2 border-b border-ink/[0.05]" style={{ borderLeft: `3px solid ${d.color}` }}>
            <span className="text-[10px] font-bold" style={{ color: d.color }}>{d.day}</span>
            <span className="text-[10px] text-ink-faint">· {d.city}</span>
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

export function FeaturesSection() {
  return (
    <section id="features" className="py-20 md:py-28 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <p className="text-xs font-semibold text-brand-400 uppercase tracking-widest mb-3">Todo lo que necesitas</p>
          <h2 className="font-display text-display-lg text-ink font-bold mb-4">
            Planifica sin límites
          </h2>
          <p className="text-ink-muted text-lg max-w-xl mx-auto">
            Desde el primer vuelo hasta el último restaurante. Tabi lo centraliza todo.
          </p>
        </div>

        {/* Bento grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* Row 1: Large (col-span-2) + AI */}
          <div className="md:col-span-2 bg-gradient-to-br from-brand-400/[0.08] via-brand-300/[0.04] to-transparent rounded-3xl p-6 border border-brand-400/[0.14] relative overflow-hidden">
            <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-brand-400/[0.06] blur-2xl pointer-events-none" />
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-brand-400/15 text-2xl mb-4">📅</span>
            <h3 className="font-display font-bold text-ink text-xl mb-2">Itinerario visual día a día</h3>
            <p className="text-ink-muted text-sm leading-relaxed max-w-sm">
              Arrastra y reorganiza lugares, añade tiempos, notas y vuelos. Cada día tiene su color y su línea de tiempo.
            </p>
            <MiniItinerary />
          </div>

          <div className="bg-gradient-to-br from-violet-500/[0.08] via-violet-400/[0.04] to-transparent rounded-3xl p-6 border border-violet-500/[0.12] relative overflow-hidden">
            <div className="absolute -bottom-8 -right-8 w-32 h-32 rounded-full bg-violet-400/[0.08] blur-xl pointer-events-none" />
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-violet-500/10 text-2xl mb-4">🤖</span>
            <h3 className="font-display font-bold text-ink text-lg mb-2">IA desde tus emails</h3>
            <p className="text-ink-muted text-sm leading-relaxed">
              Pega la confirmación de tu vuelo u hotel. Tabi extrae fechas, referencias y costes al instante.
            </p>
            <div className="mt-4 rounded-xl bg-surface/80 border border-ink/[0.06] p-3 text-[11px] space-y-1">
              <p className="text-ink-faint font-medium">Confirmación de vuelo detectada</p>
              <p className="text-ink">✈️ IB3456 · Madrid → Tokio</p>
              <p className="text-ink-muted">15 jun · Salida 10:45</p>
            </div>
          </div>

          {/* Row 2: 3 small cards */}
          <div className="bg-gradient-to-br from-emerald-500/[0.08] to-transparent rounded-3xl p-6 border border-emerald-500/[0.12]">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-500/10 text-2xl mb-4">👥</span>
            <h3 className="font-display font-bold text-ink text-lg mb-2">Colaboración real</h3>
            <p className="text-ink-muted text-sm leading-relaxed">
              Invita por enlace. Tu grupo edita en tiempo real, sin apps extra ni registros obligatorios.
            </p>
          </div>

          <div className="bg-gradient-to-br from-sky-500/[0.08] to-transparent rounded-3xl p-6 border border-sky-500/[0.12]">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-sky-500/10 text-2xl mb-4">🗺️</span>
            <h3 className="font-display font-bold text-ink text-lg mb-2">Mapa integrado</h3>
            <p className="text-ink-muted text-sm leading-relaxed">
              Visualiza tu ruta por días con segmentos de transporte y tiempos de desplazamiento reales.
            </p>
          </div>

          <div className="bg-gradient-to-br from-amber-500/[0.08] to-transparent rounded-3xl p-6 border border-amber-500/[0.12]">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-amber-500/10 text-2xl mb-4">💰</span>
            <h3 className="font-display font-bold text-ink text-lg mb-2">Presupuesto grupal</h3>
            <p className="text-ink-muted text-sm leading-relaxed">
              Divide gastos, escanea tickets y compara gasto real vs. presupuestado en tiempo real.
            </p>
          </div>

          {/* Row 3: Templates — full width */}
          <div className="md:col-span-3 bg-gradient-to-br from-rose-500/[0.06] via-brand-400/[0.04] to-transparent rounded-3xl p-6 border border-rose-400/[0.12] flex flex-col md:flex-row gap-6 items-start md:items-center">
            <div className="flex-shrink-0">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-rose-400/10 text-2xl">📦</span>
            </div>
            <div>
              <h3 className="font-display font-bold text-ink text-lg mb-1">Plantillas de agencias de viaje</h3>
              <p className="text-ink-muted text-sm leading-relaxed">
                Explora rutas curadas por expertos — Japón en 15 días, Costa Amalfi, Ruta 66. Clónalas con un clic y personalízalas. Perfecto para agencias y bloggers.
              </p>
            </div>
            <a href="/templates" className="flex-shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-ink/[0.1] text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap">
              Ver plantillas →
            </a>
          </div>

        </div>
      </div>
    </section>
  )
}
