
const testimonials = [
  {
    name: 'Marta G.',
    location: 'Madrid',
    initials: 'MG',
    avatarColor: 'bg-rose-100 text-rose-600',
    trip: 'Japón · 10 días · 6 personas',
    quote: 'Organizamos Japón con 6 amigos. Tabi eliminó todo el caos de WhatsApp — todos veíamos el itinerario actualizado en tiempo real y sin líos.',
  },
  {
    name: 'Alejandro R.',
    location: 'Barcelona',
    initials: 'AR',
    avatarColor: 'bg-violet-100 text-violet-600',
    trip: 'Tailandia · 14 días · 2 personas',
    quote: 'La IA que lee los emails de confirmación me ahorró horas. Pegué el PDF del vuelo y en segundos tenía vuelo, hora y referencia registrados.',
  },
  {
    name: 'Laura M.',
    location: 'Sevilla',
    initials: 'LM',
    avatarColor: 'bg-emerald-100 text-emerald-600',
    trip: 'Italia · 12 días · 2 personas',
    quote: 'Para nuestro viaje de bodas por Italia fue perfecto. El presupuesto compartido en tiempo real evitó más de una discusión sobre quién debía qué.',
  },
]

function Stars() {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} viewBox="0 0 12 12" className="w-3 h-3 fill-amber-400">
          <path d="M6 1l1.25 2.5L10 4l-2 2 .5 3L6 8l-2.5 1.5L4 6.5 2 4l2.75-.5z" />
        </svg>
      ))}
    </div>
  )
}

export function TestimonialsSection() {
  return (
    <section className="py-20 md:py-28 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <p className="text-xs font-semibold text-brand-400 uppercase tracking-widest mb-3">Viajeros que confían en Tabi</p>
          <h2 className="font-display text-display-lg text-ink font-bold mb-4">
            El viaje perfecto<br className="hidden md:block" /> empieza aquí
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map(t => (
            <div key={t.name} className="bg-surface-muted rounded-3xl p-6 border border-ink/[0.06] flex flex-col gap-4 hover:border-ink/[0.12] transition-colors">
              {/* Stars */}
              <Stars />

              {/* Quote */}
              <p className="text-ink-muted text-sm leading-relaxed flex-1">
                &ldquo;{t.quote}&rdquo;
              </p>

              {/* Author */}
              <div className="flex items-center gap-3 pt-2 border-t border-ink/[0.06]">
                <div className={`w-9 h-9 rounded-full ${t.avatarColor} flex items-center justify-center text-xs font-bold flex-shrink-0`}>
                  {t.initials}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink leading-tight">{t.name}</p>
                  <p className="text-[11px] text-ink-faint">{t.trip}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
