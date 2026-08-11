'use client'
import Link from 'next/link'
import { ArrowLeft, Calendar, BookOpen, BedDouble, Plane, Heart, Wallet, Users, MapPin, ChevronDown, Map, ClipboardCheck, Ticket, Navigation, MoreHorizontal, FileText } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces } from '@/lib/trips/places'
import { DAY_COLORS } from '@/lib/trips/routes'
import { ThemeToggle } from '@/components/ThemeToggle'

export type TripSection = 'today' | 'itinerary' | 'before' | 'notes' | 'stays' | 'flights' | 'bookings' | 'documents' | 'wishlist' | 'budget' | 'people' | 'map'

export const TRIP_SECTIONS: Array<{ id: TripSection; label: string; icon: React.ElementType; mobileOnly?: boolean; todayOnly?: boolean }> = [
  // "Hoy" solo existe mientras el viaje está en curso (todayOnly)
  { id: 'today',     label: 'Hoy',             icon: Navigation, todayOnly: true },
  { id: 'itinerary', label: 'Itinerario',      icon: Calendar  },
  { id: 'map',       label: 'Mapa',            icon: Map,       mobileOnly: true },
  { id: 'before',    label: 'Antes de viajar', icon: ClipboardCheck },
  { id: 'notes',     label: 'Notas',           icon: BookOpen  },
  { id: 'stays',     label: 'Hospedaje',       icon: BedDouble },
  { id: 'flights',   label: 'Transporte',      icon: Plane     },
  { id: 'bookings',  label: 'Reservas',        icon: Ticket    },
  // Ronda R (R3) — sin mobileOnly/primaria: cae en "Más" en móvil por
  // defecto (mismo criterio ya usado por before/notes/wishlist/people).
  { id: 'documents', label: 'Documentos',      icon: FileText  },
  { id: 'wishlist',  label: 'Lista de deseos', icon: Heart     },
  { id: 'budget',    label: 'Presupuesto',     icon: Wallet    },
  { id: 'people',    label: 'Colaboradores',   icon: Users     },
]

interface Props {
  trip: TripWithStatus
  activeSection: TripSection
  onSectionChange: (s: TripSection) => void
  itinerary?: DayWithPlaces[]
}

export function TripSidebar({ trip, activeSection, onSectionChange, itinerary = [] }: Props) {
  const cityList  = trip.destinations.map(d => d.city).filter(Boolean).join(' · ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`
    : null

  return (
    <aside className="hidden md:flex flex-col fixed left-0 top-0 h-full w-[240px] bg-surface border-r border-ink/[0.06] z-30 overflow-hidden">

      {/* ── Trip identity ─────────────────────────────── */}
      <div className="flex-shrink-0">
        {/* Cover photo strip */}
        {trip.cover_url && (
          <div className="relative h-[112px] overflow-hidden border-b border-ink/[0.06]">
            <img src={trip.cover_url} alt={trip.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/5" />
            <Link
              href="/trips"
              className="absolute top-3 left-3 inline-flex items-center gap-1 text-[11px] text-white/80 hover:text-white transition-colors"
            >
              <ArrowLeft size={11} />
              Mis viajes
            </Link>
            <div className="absolute bottom-3 left-3 right-3">
              <p className="text-[13px] font-bold text-white leading-snug line-clamp-1">{trip.title}</p>
              {cityList && (
                <div className="flex items-center gap-1 mt-0.5">
                  <MapPin size={9} className="text-white/60" />
                  <p className="text-[10px] text-white/70 truncate">{cityList}</p>
                </div>
              )}
              {dateRange && (
                <p className="text-[9px] text-white/45 mt-0.5">{dateRange}</p>
              )}
            </div>
          </div>
        )}

        {!trip.cover_url && (
          <div className="px-4 pt-4 pb-3 border-b border-ink/[0.06]">
            <Link href="/trips" className="inline-flex items-center gap-1.5 text-[11px] text-ink-faint hover:text-ink mb-2">
              <ArrowLeft size={11} />
              Mis viajes
            </Link>
            <p className="text-[13px] font-bold text-ink leading-snug">{trip.title}</p>
            {cityList  && <p className="text-[11px] text-ink-faint mt-0.5 truncate">{cityList}</p>}
            {dateRange && <p className="text-[11px] text-ink-faint/60 mt-0.5">{dateRange}</p>}
          </div>
        )}
      </div>

      {/* ── Scrollable body ────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">

        {/* ── Section nav ─────────────────────────────── */}
        <nav className="px-2 pt-2 pb-1 space-y-0.5">
          {TRIP_SECTIONS.filter(s => !s.mobileOnly && (!s.todayOnly || trip.status === 'active')).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => onSectionChange(id)}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] transition-colors text-left',
                activeSection === id
                  ? 'bg-brand-50 text-brand-500 font-semibold'
                  : 'text-ink-muted font-medium hover:text-ink hover:bg-surface-subtle'
              )}
            >
              <Icon size={17} className={cn('flex-shrink-0', activeSection === id ? 'text-brand-500' : '')} />
              {label}
            </button>
          ))}
        </nav>

        {/* ── Itinerary tree ─────────────────────────── */}
        {itinerary.length > 0 && (
          <div className="mt-2 border-t border-ink/[0.06]">
            <p className="px-4 pt-3 pb-1.5 text-[11px] font-semibold text-ink-faint">
              Días
            </p>
            <div className="px-2 pb-3 space-y-0.5">
              {itinerary.map((day, i) => (
                <DayTreeItem
                  key={day.id}
                  day={day}
                  color={DAY_COLORS[i % DAY_COLORS.length]}
                  onSelect={() => {
                    onSectionChange('itinerary')
                    // scroll to day after tab switch
                    setTimeout(() => {
                      document.getElementById(`day-${day.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }, 100)
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Footer ─────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-2 pb-3 pt-2 border-t border-ink/[0.06]">
        <ThemeToggle />
      </div>
    </aside>
  )
}

function DayTreeItem({ day, color, onSelect }: { day: DayWithPlaces; color: string; onSelect: () => void }) {
  const [open, setOpen] = useState(false)
  const hasPlaces = day.places.length > 0

  const label = day.date
    ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
    : `Día ${day.day_number}`

  return (
    <div>
      <button
        onClick={() => { setOpen(v => !v); onSelect() }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-surface-subtle transition-colors text-left group"
      >
        {/* Color dot */}
        <div className="flex-shrink-0 w-2 h-2 rounded-full" style={{ background: color }} />
        <span className="flex-1 text-[12px] font-medium text-ink-muted group-hover:text-ink capitalize truncate">
          {label}
        </span>
        {hasPlaces && (
          <ChevronDown
            size={12}
            className={cn('flex-shrink-0 text-ink-faint transition-transform duration-150', open && 'rotate-180')}
          />
        )}
      </button>

      {open && hasPlaces && (
        <div className="ml-5 pl-2 border-l border-ink/[0.07] mb-1 space-y-0.5">
          {day.places.map(place => (
            <button
              key={place.id}
              onClick={onSelect}
              className="w-full text-left px-2 py-1 rounded-lg text-[11px] text-ink-faint hover:text-ink hover:bg-surface-subtle transition-colors truncate"
            >
              {place.title}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function TripBottomNav({ activeSection, onSectionChange, showToday }: Omit<Props, 'trip' | 'itinerary'> & { showToday?: boolean }) {
  const [moreOpen, setMoreOpen] = useState(false)

  const all = TRIP_SECTIONS.filter(s => !s.todayOnly || showToday)
  // 4 secciones fijas + "Más" (evita la barra con scroll horizontal en móvil).
  const primaryIds: TripSection[] = showToday
    ? ['today', 'itinerary', 'map', 'budget']
    : ['itinerary', 'map', 'stays', 'budget']
  const primary = primaryIds.map(id => all.find(s => s.id === id)).filter(Boolean) as typeof all
  const more    = all.filter(s => !primaryIds.includes(s.id))
  const moreActive = more.some(s => s.id === activeSection)

  const pick = (id: TripSection) => { onSectionChange(id); setMoreOpen(false) }

  return (
    <>
      {/* Panel "Más" — rejilla con el resto de secciones */}
      {moreOpen && (
        <>
          <div className="md:hidden fixed inset-0 z-30 bg-ink/40" onClick={() => setMoreOpen(false)} />
          <div
            className="md:hidden fixed inset-x-0 z-40 bg-surface rounded-t-3xl border-t border-ink/[0.06] shadow-hero px-4 pt-3"
            style={{ bottom: 0, paddingBottom: 'calc(16px + var(--tabi-safe-bottom))' }}
          >
            <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
            <div className="grid grid-cols-4 gap-2">
              {more.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => pick(id)}
                  className={cn(
                    'flex flex-col items-center gap-1.5 py-3 rounded-2xl transition-colors',
                    activeSection === id ? 'bg-brand-50 text-brand-500' : 'text-ink-muted hover:bg-surface-subtle',
                  )}
                >
                  <Icon size={20} strokeWidth={activeSection === id ? 2.25 : 1.75} />
                  <span className="text-[10.5px] font-medium leading-tight text-center">{label.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      <div
        className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-surface border-t border-ink/[0.06] grid"
        style={{ gridTemplateColumns: `repeat(${primary.length + 1}, 1fr)`, paddingBottom: 'var(--tabi-safe-bottom)' }}
      >
        {primary.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => pick(id)}
            className={cn(
              'tap flex flex-col items-center justify-center gap-1 min-h-[52px] py-2 transition-colors',
              activeSection === id ? 'text-brand-400' : 'text-ink-muted',
            )}
          >
            <Icon size={20} strokeWidth={activeSection === id ? 2.25 : 1.75} />
            <span className={cn('text-[10px]', activeSection === id ? 'font-semibold' : 'font-medium')}>{label.split(' ')[0]}</span>
          </button>
        ))}
        <button
          onClick={() => setMoreOpen(v => !v)}
          className={cn(
            'flex flex-col items-center justify-center gap-1 min-h-[52px] py-2 transition-colors',
            moreOpen || moreActive ? 'text-brand-400' : 'text-ink-muted',
          )}
        >
          <MoreHorizontal size={20} strokeWidth={moreOpen || moreActive ? 2.25 : 1.75} />
          <span className={cn('text-[10px]', moreOpen || moreActive ? 'font-semibold' : 'font-medium')}>Más</span>
        </button>
      </div>
    </>
  )
}
