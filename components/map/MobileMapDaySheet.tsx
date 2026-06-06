'use client'
import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronUp, MapPin } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type DayWithPlaces, type Place } from '@/lib/trips/places'
import { DAY_COLORS } from '@/lib/trips/routes'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'

interface Props {
  days: DayWithPlaces[]
  onPlaceFocus: (place: Place) => void
  bottomOffset?: number
}

const PEEK_HEIGHT     = 168
const EXPANDED_RATIO  = 0.62
const EASE_OUT        = [0.23, 1, 0.32, 1] as const

export function MobileMapDaySheet({ days, onPlaceFocus, bottomOffset = 64 }: Props) {
  const daysWithPlaces = useMemo(() => days.filter(d => d.places.length > 0), [days])
  const firstId        = daysWithPlaces[0]?.id ?? days[0]?.id ?? ''
  const [activeId, setActiveId] = useState(firstId)
  const [expanded, setExpanded] = useState(false)

  const active = days.find(d => d.id === activeId) ?? days[0]
  const places = active?.places ?? []

  const expandedHeight = typeof window !== 'undefined'
    ? Math.round(window.innerHeight * EXPANDED_RATIO)
    : 480

  if (days.length === 0) return null

  return (
    <motion.div
      drag="y"
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={0.12}
      onDragEnd={(_, info) => {
        if (info.offset.y < -40 || info.velocity.y < -300) setExpanded(true)
        else if (info.offset.y > 40 || info.velocity.y > 300) setExpanded(false)
      }}
      initial={false}
      animate={{ height: expanded ? expandedHeight : PEEK_HEIGHT }}
      transition={{ duration: 0.36, ease: EASE_OUT }}
      style={{ bottom: `calc(${bottomOffset}px + var(--tabi-safe-bottom))` }}
      className="fixed inset-x-0 z-20 bg-surface/96 backdrop-blur-xl border-t border-ink/[0.08] rounded-t-3xl overflow-hidden flex flex-col touch-none"
    >
      {/* Drag handle */}
      <button
        onClick={() => setExpanded(v => !v)}
        className="flex-shrink-0 w-full flex items-center justify-center pt-2 pb-1"
        aria-label={expanded ? 'Contraer' : 'Expandir'}
      >
        <div className="w-10 h-1 rounded-full bg-ink/[0.20]" />
      </button>

      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between gap-3 px-4 pt-1 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <p className="font-display text-[16px] text-ink font-semibold leading-none truncate">
            Lugares del día
          </p>
          <span className="text-[12px] text-ink-faint flex-shrink-0">
            {places.length}
          </span>
        </div>
        <button
          onClick={() => setExpanded(v => !v)}
          className="flex items-center gap-1 text-[12px] font-medium text-brand-400 hover:text-brand-500 transition-colors"
        >
          {expanded ? 'Contraer' : 'Expandir'}
          <ChevronUp
            size={13}
            className={cn(
              'transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]',
              !expanded && 'rotate-180',
            )}
          />
        </button>
      </div>

      {/* Day chip selector */}
      {days.length > 1 && (
        <div className="flex-shrink-0 overflow-x-auto scrollbar-hide px-4 pb-2.5">
          <div className="flex items-center gap-1.5">
            {days.map((d, i) => {
              const color = DAY_COLORS[i % DAY_COLORS.length]
              const isActive = d.id === activeId
              return (
                <button
                  key={d.id}
                  onClick={() => setActiveId(d.id)}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-colors flex-shrink-0',
                    isActive
                      ? 'bg-ink/[0.08] text-ink'
                      : 'text-ink-faint hover:text-ink-muted hover:bg-ink/[0.04]',
                  )}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                  Día {d.day_number}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Body */}
      <AnimatePresence initial={false} mode="wait">
        {expanded ? (
          <motion.div
            key="expanded"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 overflow-y-auto px-4 pb-6 space-y-1"
          >
            {places.length === 0 ? (
              <EmptyDay />
            ) : (
              places.map((p, i) => <PlaceRow key={p.id} place={p} index={i + 1} onFocus={() => onPlaceFocus(p)} />)
            )}
          </motion.div>
        ) : (
          <motion.div
            key="peek"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 overflow-x-auto scrollbar-hide px-4 pb-3"
          >
            {places.length === 0 ? (
              <EmptyDay />
            ) : (
              <div className="flex items-stretch gap-2.5 h-full">
                {places.map((p, i) => (
                  <PlaceMiniCard key={p.id} place={p} index={i + 1} onClick={() => onPlaceFocus(p)} />
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function PlaceMiniCard({ place, index, onClick }: { place: Place; index: number; onClick: () => void }) {
  const config = CATEGORY_CONFIG[place.category]
  const Icon   = config.icon
  return (
    <button
      onClick={onClick}
      className="flex-shrink-0 w-[148px] flex flex-col items-stretch text-left rounded-2xl bg-surface-subtle/60 border border-ink/[0.06] overflow-hidden transition-[transform,border-color] duration-200 active:scale-[0.98] hover:border-ink/[0.12]"
    >
      <div className="relative aspect-[16/10] bg-surface-subtle">
        {place.photo_url ? (
          <img src={place.photo_url} alt={place.title} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center" style={{ background: `${config.dot}18` }}>
            <Icon size={20} style={{ color: config.dot }} />
          </div>
        )}
        <div className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-surface/90 backdrop-blur-sm flex items-center justify-center">
          <span className="text-[10px] font-bold text-ink leading-none">{index}</span>
        </div>
      </div>
      <div className="px-2.5 py-2 flex flex-col gap-0.5">
        <p className="text-[12px] font-semibold text-ink truncate">{place.title}</p>
        <p className="text-[10.5px] text-ink-faint truncate">
          {place.start_time?.slice(0, 5) ?? config.label}
        </p>
      </div>
    </button>
  )
}

function PlaceRow({ place, index, onFocus }: { place: Place; index: number; onFocus: () => void }) {
  const config = CATEGORY_CONFIG[place.category]
  const Icon   = config.icon
  return (
    <button
      onClick={onFocus}
      className="w-full flex items-center gap-3 py-2.5 px-2 -mx-2 rounded-xl text-left transition-colors hover:bg-ink/[0.04]"
    >
      <div className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center" style={{ background: config.dot }}>
        <span className="text-[11px] font-bold text-white leading-none">{index}</span>
      </div>
      {place.photo_url ? (
        <img src={place.photo_url} alt={place.title} className="flex-shrink-0 w-12 h-12 rounded-xl object-cover" loading="lazy" />
      ) : (
        <div className="flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: `${config.dot}18` }}>
          <Icon size={18} style={{ color: config.dot }} />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-semibold text-ink truncate">{place.title}</p>
        <p className="text-[11.5px] text-ink-faint truncate">
          <span style={{ color: config.dot }}>{config.label}</span>
          {place.start_time && <> · {place.start_time.slice(0, 5)}</>}
          {place.address && <> · {place.address.split(',')[0]}</>}
        </p>
      </div>
    </button>
  )
}

function EmptyDay() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-6">
      <MapPin size={20} className="text-ink-faint/60 mb-1.5" />
      <p className="text-[12.5px] text-ink-faint">Sin lugares en este día</p>
    </div>
  )
}
