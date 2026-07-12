import { type Locale } from '@/lib/i18n'

const T = {
  es: {
    h2a: 'El viaje perfecto',
    h2b: 'empieza aquí',
    testimonials: [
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
    ],
  },
  en: {
    h2a: 'The perfect trip',
    h2b: 'starts here',
    testimonials: [
      {
        name: 'Marta G.',
        location: 'Madrid',
        initials: 'MG',
        avatarColor: 'bg-rose-100 text-rose-600',
        trip: 'Japan · 10 days · 6 people',
        quote: 'We planned Japan with 6 friends. Tabi killed the WhatsApp chaos — everyone saw the up-to-date itinerary in real time, no mix-ups.',
      },
      {
        name: 'Alejandro R.',
        location: 'Barcelona',
        initials: 'AR',
        avatarColor: 'bg-violet-100 text-violet-600',
        trip: 'Thailand · 14 days · 2 people',
        quote: 'The AI that reads confirmation emails saved me hours. I pasted the flight PDF and seconds later the flight, time and booking reference were all logged.',
      },
      {
        name: 'Laura M.',
        location: 'Sevilla',
        initials: 'LM',
        avatarColor: 'bg-emerald-100 text-emerald-600',
        trip: 'Italy · 12 days · 2 people',
        quote: 'It was perfect for our honeymoon around Italy. The shared real-time budget saved us more than one argument about who owed what.',
      },
    ],
  },
} as const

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

export function TestimonialsSection({ locale = 'es' }: { locale?: Locale }) {
  const t = T[locale]

  return (
    <section className="py-20 md:py-28 bg-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <h2 className="font-display text-display-lg text-ink font-bold mb-4">
            {t.h2a}<br className="hidden md:block" /> {t.h2b}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {t.testimonials.map(item => (
            <div key={item.name} className="bg-surface-muted rounded-3xl p-6 border border-ink/[0.06] flex flex-col gap-4 hover:border-ink/[0.12] transition-[border-color] duration-200">
              {/* Stars */}
              <Stars />

              {/* Quote */}
              <p className="text-ink-muted text-sm leading-relaxed flex-1">
                &ldquo;{item.quote}&rdquo;
              </p>

              {/* Author */}
              <div className="flex items-center gap-3 pt-2 border-t border-ink/[0.06]">
                <div className={`w-9 h-9 rounded-full ${item.avatarColor} flex items-center justify-center text-xs font-bold flex-shrink-0`}>
                  {item.initials}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink leading-tight">{item.name}</p>
                  <p className="text-[11px] text-ink-faint">{item.trip}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
