'use client'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { Calendar, Users, DollarSign } from 'lucide-react'
import { useTripCreate } from '@/lib/context/TripCreateContext'

const hints = [
  { icon: Calendar, label: 'Itinerario día a día', desc: 'Arrastra lugares y organiza tu ruta visualmente.' },
  { icon: Users,    label: 'Comparte con tu grupo', desc: 'Invita por enlace o QR, edición en tiempo real.' },
  { icon: DollarSign, label: 'Controla el gasto',  desc: 'Presupuesto, split de gastos y escaneo de tickets.' },
]

const fadeUp = {
  hidden:  { opacity: 0, y: 14 },
  visible: (i: number) => ({ opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.23, 1, 0.32, 1] as const, delay: i * 0.06 } }),
}

export function EmptyState() {
  const { openCreateModal } = useTripCreate()

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
      className="flex flex-col items-center py-16 px-4"
    >
      <TravelIllustration />

      <h2 className="font-display text-2xl text-ink mt-7 font-semibold text-center">
        Tu próxima aventura te espera
      </h2>
      <p className="text-ink-muted text-sm mt-2.5 max-w-sm text-center text-balance leading-relaxed">
        Planifica destinos, fechas y actividades en un solo lugar. Comparte con quien quieras.
      </p>

      {/* CTAs */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={openCreateModal}
          className="px-5 py-2.5 bg-brand-400 text-white text-sm font-semibold rounded-xl shadow-floating hover:bg-brand-500 active:scale-[0.97] transition-[background-color,transform] duration-150"
        >
          Crear mi primer viaje
        </button>
        <Link
          href="/templates"
          className="px-5 py-2.5 bg-surface border border-ink/[0.12] text-ink text-sm font-semibold rounded-xl hover:bg-surface-subtle hover:border-ink/[0.18] active:scale-[0.97] transition-[background-color,border-color,transform] duration-150"
        >
          Ver plantillas →
        </Link>
      </div>

      {/* Feature hints — staggered */}
      <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl">
        {hints.map((h, i) => (
          <motion.div
            key={h.label}
            custom={i}
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="flex flex-col items-start text-left p-4 bg-surface rounded-xl border border-ink/[0.06] shadow-[0_1px_2px_rgba(26,23,20,0.04)] transition-[border-color,box-shadow] duration-150 hover:border-ink/[0.12] hover:shadow-card-hover"
          >
            <span className="w-9 h-9 rounded-lg bg-brand-50 flex items-center justify-center mb-3">
              <h.icon size={18} className="text-brand-500" strokeWidth={1.75} />
            </span>
            <p className="font-semibold text-[13px] text-ink mb-1">{h.label}</p>
            <p className="text-xs text-ink-muted leading-relaxed">{h.desc}</p>
          </motion.div>
        ))}
      </div>
    </motion.div>
  )
}

function TravelIllustration() {
  return (
    <svg width="160" height="140" viewBox="0 0 160 140" fill="none" aria-hidden="true">
      <ellipse cx="80" cy="130" rx="70" ry="10" fill="#f1ede8" />
      <rect x="42" y="58" width="76" height="58" rx="8" fill="#FF6B6B" />
      <rect x="42" y="58" width="76" height="58" rx="8" fill="url(#suiteGrad)" />
      <rect x="60" y="44" width="40" height="20" rx="10" fill="none" stroke="#FF6B6B" strokeWidth="6"/>
      <rect x="42" y="82" width="76" height="8" fill="rgba(255,255,255,0.25)" />
      <rect x="72" y="72" width="16" height="12" rx="3" fill="white" opacity="0.9" />
      <circle cx="20" cy="30" r="3" fill="#FF6B6B" opacity="0.4" />
      <circle cx="135" cy="20" r="4" fill="#FF6B6B" opacity="0.3" />
      <circle cx="148" cy="50" r="2.5" fill="#FF6B6B" opacity="0.5" />
      <circle cx="12" cy="60" r="2" fill="#FF6B6B" opacity="0.35" />
      <g transform="translate(95 18) rotate(-20)">
        <path d="M0 8 L28 0 L24 8 L28 16 Z" fill="#1a1714" opacity="0.15" />
        <path d="M8 4 L16 8 L8 12 Z" fill="#1a1714" opacity="0.1" />
      </g>
      <defs>
        <linearGradient id="suiteGrad" x1="42" y1="58" x2="118" y2="116" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0.15" />
          <stop offset="1" stopColor="black" stopOpacity="0.1" />
        </linearGradient>
      </defs>
    </svg>
  )
}
