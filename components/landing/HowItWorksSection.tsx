
const steps = [
  {
    n: '01',
    emoji: '✏️',
    title: 'Crea tu viaje',
    desc: 'Dale un nombre, elige fechas y destinos. Tabi genera el calendario de días automáticamente.',
    color: { bg: 'bg-brand-400/10', text: 'text-brand-500', border: 'border-brand-400/20', num: '#ff6b6b' },
    detail: '< 1 minuto',
  },
  {
    n: '02',
    emoji: '📍',
    title: 'Añade lugares y actividades',
    desc: 'Busca en Google Places, arrastra desde tu lista de deseos o deja que la IA sugiera en base a tu ruta.',
    color: { bg: 'bg-violet-500/10', text: 'text-violet-500', border: 'border-violet-500/20', num: '#7c6af7' },
    detail: 'Google Places integrado',
  },
  {
    n: '03',
    emoji: '🚀',
    title: 'Comparte y viaja',
    desc: 'Invita por enlace o QR. Tu grupo edita en tiempo real desde móvil o escritorio, sin instalar nada.',
    color: { bg: 'bg-emerald-500/10', text: 'text-emerald-600', border: 'border-emerald-500/20', num: '#22a77d' },
    detail: 'Sin apps ni registros extra',
  },
]

export function HowItWorksSection() {
  return (
    <section id="how" className="py-20 md:py-28 bg-surface-muted">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <p className="text-xs font-semibold text-brand-400 uppercase tracking-widest mb-3">Simple y rápido</p>
          <h2 className="font-display text-display-lg text-ink font-bold">
            De cero a itinerario<br className="hidden md:block" /> en minutos
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {/* Connecting line — desktop only */}
          <div className="hidden md:block absolute top-10 left-[calc(16.66%+2rem)] right-[calc(16.66%+2rem)] h-px bg-gradient-to-r from-transparent via-ink/[0.12] to-transparent" />

          {steps.map(s => (
            <div key={s.n} className="flex flex-col items-center text-center relative">
              {/* Step circle */}
              <div className={`relative z-10 w-20 h-20 rounded-2xl bg-surface border ${s.color.border} shadow-card flex flex-col items-center justify-center mb-6 group`}>
                <span className="text-2xl mb-0.5">{s.emoji}</span>
                <span className={`text-[10px] font-bold ${s.color.text} tabular-nums`}>{s.n}</span>
              </div>

              <h3 className="font-display font-semibold text-ink text-xl mb-3">{s.title}</h3>
              <p className="text-ink-muted text-sm leading-relaxed max-w-xs mb-3">{s.desc}</p>

              {/* Detail chip */}
              <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full ${s.color.bg} ${s.color.text} text-[11px] font-semibold`}>
                {s.detail}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
