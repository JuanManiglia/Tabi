'use client'
import { motion } from 'framer-motion'
import { useTripCreate } from '@/lib/context/TripCreateContext'

export function EmptyState() {
  const { openCreateModal } = useTripCreate()

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col items-center justify-center py-20 text-center px-4"
    >
      <TravelIllustration />
      <h2 className="font-display text-display-sm text-ink mt-8 font-semibold">
        Tu próxima aventura te espera
      </h2>
      <p className="text-ink-muted text-base mt-3 max-w-xs text-balance">
        Planifica destinos, fechas y actividades en un solo lugar. Comparte con quien quieras.
      </p>
      <button
        onClick={openCreateModal}
        className="mt-8 px-6 py-3 bg-brand-400 text-white font-medium rounded-full shadow-floating hover:bg-brand-500 transition-colors duration-150"
      >
        Planifica tu primer viaje
      </button>
    </motion.div>
  )
}

function TravelIllustration() {
  return (
    <svg width="160" height="140" viewBox="0 0 160 140" fill="none" aria-hidden="true">
      {/* Sky */}
      <ellipse cx="80" cy="130" rx="70" ry="10" fill="#f1ede8" />
      {/* Suitcase body */}
      <rect x="42" y="58" width="76" height="58" rx="8" fill="#FF6B6B" />
      <rect x="42" y="58" width="76" height="58" rx="8" fill="url(#suiteGrad)" />
      {/* Suitcase handle */}
      <rect x="60" y="44" width="40" height="20" rx="10" fill="none" stroke="#FF6B6B" strokeWidth="6"/>
      {/* Suitcase stripe */}
      <rect x="42" y="82" width="76" height="8" fill="rgba(255,255,255,0.25)" />
      {/* Lock */}
      <rect x="72" y="72" width="16" height="12" rx="3" fill="white" opacity="0.9" />
      {/* Stars */}
      <circle cx="20" cy="30" r="3" fill="#FF6B6B" opacity="0.4" />
      <circle cx="135" cy="20" r="4" fill="#FF6B6B" opacity="0.3" />
      <circle cx="148" cy="50" r="2.5" fill="#FF6B6B" opacity="0.5" />
      <circle cx="12" cy="60" r="2" fill="#FF6B6B" opacity="0.35" />
      {/* Plane */}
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
