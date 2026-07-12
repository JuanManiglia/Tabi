import { PenLine, MapPin, Share2 } from 'lucide-react'
import { type Locale } from '@/lib/i18n'

const STEP_ICONS = [PenLine, MapPin, Share2]

const T = {
  es: {
    h2a: 'De cero a itinerario',
    h2b: 'en minutos',
    steps: [
      {
        n: '01',
        title: 'Crea tu viaje',
        desc: 'Dale un nombre, elige fechas y destinos. Tabi genera el calendario de días automáticamente.',
        detail: '< 1 minuto',
      },
      {
        n: '02',
        title: 'Añade lugares y actividades',
        desc: 'Busca en Google Places, arrastra desde tu lista de deseos o deja que la IA sugiera en base a tu ruta.',
        detail: 'Google Places integrado',
      },
      {
        n: '03',
        title: 'Comparte y viaja',
        desc: 'Invita por enlace o QR. Tu grupo edita en tiempo real desde móvil o escritorio, sin instalar nada.',
        detail: 'Sin apps ni registros extra',
      },
    ],
  },
  en: {
    h2a: 'From zero to itinerary',
    h2b: 'in minutes',
    steps: [
      {
        n: '01',
        title: 'Create your trip',
        desc: 'Give it a name, pick dates and destinations. Tabi builds the day-by-day calendar automatically.',
        detail: '< 1 minute',
      },
      {
        n: '02',
        title: 'Add places and activities',
        desc: 'Search Google Places, drag from your wishlist, or let AI suggest stops based on your route.',
        detail: 'Google Places built in',
      },
      {
        n: '03',
        title: 'Share and go',
        desc: 'Invite with a link or QR. Your group edits in real time from phone or desktop — nothing to install.',
        detail: 'No extra apps or sign-ups',
      },
    ],
  },
} as const

export function HowItWorksSection({ locale = 'es' }: { locale?: Locale }) {
  const t = T[locale]

  return (
    <section id="how" className="py-20 md:py-28 bg-surface-muted">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        <div className="text-center mb-14">
          <h2 className="font-display text-display-lg text-ink font-bold">
            {t.h2a}<br className="hidden md:block" /> {t.h2b}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {/* Connecting line — desktop only */}
          <div className="hidden md:block absolute top-10 left-[calc(16.66%+2rem)] right-[calc(16.66%+2rem)] h-px bg-gradient-to-r from-transparent via-ink/[0.12] to-transparent" />

          {t.steps.map((s, i) => {
            const Icon = STEP_ICONS[i]
            return (
              <div key={s.n} className="flex flex-col items-center text-center relative">
                {/* Step circle */}
                <div className="relative z-10 w-20 h-20 rounded-2xl bg-surface border border-brand-400/20 shadow-card flex flex-col items-center justify-center mb-6">
                  <Icon size={22} className="text-brand-400 mb-0.5" strokeWidth={1.75} />
                  <span className="text-[10px] font-bold text-brand-400/70 tabular-nums">{s.n}</span>
                </div>

                <h3 className="font-display font-semibold text-ink text-xl mb-3">{s.title}</h3>
                <p className="text-ink-muted text-sm leading-relaxed max-w-xs mb-3">{s.desc}</p>

                {/* Detail chip */}
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-brand-400/10 text-brand-500 text-[11px] font-semibold">
                  {s.detail}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
