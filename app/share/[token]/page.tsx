import { notFound } from 'next/navigation'
import Link from 'next/link'
import { type Metadata } from 'next'
import { cache } from 'react'
import { MapPin, Calendar, BedDouble, LogOut } from 'lucide-react'
import { getTripByShareToken } from '@/lib/trips/share-server'
import { getTripItinerary, type DayWithPlaces, type Place } from '@/lib/trips/places'
import { getTripAccommodations } from '@/lib/trips/accommodations-server'
import { getStayForDay, getCheckInForDay, getCheckOutForDay, type Accommodation } from '@/lib/trips/accommodations'
import { DAY_COLORS } from '@/lib/trips/routes'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { TabiLogo } from '@/components/ui/TabiLogo'

export const dynamic = 'force-dynamic'

// Deduplicate the DB call between generateMetadata and the page
const getTripCached = cache(getTripByShareToken)

function formatDate(d: string, opts?: Intl.DateTimeFormatOptions) {
  return new Date(d + 'T00:00:00').toLocaleDateString('es-ES', opts ?? { day: 'numeric', month: 'short', year: 'numeric' })
}

function getDuration(start: string, end: string): number {
  return Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1
}

// ─── Open Graph metadata ──────────────────────────────────────────────────────

export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const trip = await getTripCached(params.token)
  if (!trip) return { title: 'Tabi — Planificador de viajes' }

  const cityList = trip.destinations.map((d: { city: string }) => d.city).filter(Boolean).join(' · ')
  const duration = trip.start_date && trip.end_date ? getDuration(trip.start_date, trip.end_date) : null
  const desc     = [cityList, duration && `${duration} días`].filter(Boolean).join(' · ')
  const images   = trip.cover_url ? [{ url: trip.cover_url, width: 1200, height: 630, alt: trip.title }] : []

  return {
    title: `${trip.title} · Tabi`,
    description: desc || 'Itinerario de viaje compartido con Tabi',
    openGraph: {
      title: trip.title,
      description: desc || 'Itinerario de viaje compartido con Tabi',
      images,
      type: 'website',
      siteName: 'Tabi',
    },
    twitter: {
      card: 'summary_large_image',
      title: trip.title,
      description: desc || 'Itinerario de viaje compartido con Tabi',
      images: images.map(i => i.url),
    },
  }
}

// ─── Hotel item (read-only) ───────────────────────────────────────────────────

function HotelReadOnly({ a, dayColor, isCheckOut }: { a: Accommodation; dayColor: string; isCheckOut?: boolean }) {
  return (
    <div className="flex items-start gap-3 mb-3">
      <div className="flex-shrink-0 pt-3 flex flex-col items-center">
        <div className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ring-[3px] ring-surface" style={{ background: dayColor + 'cc' }}>
          <BedDouble size={14} className="text-white" />
        </div>
      </div>
      <div className="flex-1 min-w-0 bg-surface rounded-2xl overflow-hidden border border-ink/[0.07] shadow-sm">
        <div className="flex min-h-[72px]">
          <div className="flex-shrink-0 w-1.5 self-stretch" style={{ background: dayColor + 'aa' }} />
          <div className="flex-1 min-w-0 px-3.5 py-3 space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: dayColor + '18', color: dayColor }}>
                {isCheckOut ? <><LogOut size={9} /> Check-out hoy</> : <><BedDouble size={9} /> Alojamiento</>}
              </span>
              <span className="text-[10px] text-ink-faint/60">hasta {formatDate(a.check_out_date, { day: 'numeric', month: 'short' })}</span>
            </div>
            <p className="text-[14px] font-bold text-ink leading-snug">{a.name}</p>
            {a.address && <p className="text-[11px] text-ink-faint truncate">{a.address}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Check-in banner (compact notice — el hotel al que se llega hoy) ──────────

function CheckInBanner({ accommodation }: { accommodation: Accommodation }) {
  const time = accommodation.check_in_time?.slice(0, 5)
  return (
    <div className="flex items-center gap-2.5 px-3 py-2 mb-3 rounded-xl bg-surface-muted border border-ink/[0.06]">
      <BedDouble size={13} className="text-ink-faint flex-shrink-0" />
      <span className="text-[11px] font-semibold text-ink-muted">Check-in · </span>
      <span className="text-[11px] text-ink-muted truncate">{accommodation.name}</span>
      {/* Sin check_in_time real, "por la tarde" es solo una etiqueta visual —
          nunca se persiste una hora inventada. */}
      <span className="text-[11px] text-ink-faint flex-shrink-0 tabular-nums ml-auto">{time ?? 'por la tarde'}</span>
    </div>
  )
}

// ─── Day card ─────────────────────────────────────────────────────────────────

function ReadOnlyDayCard({ day, dayIndex, accommodations }: { day: DayWithPlaces; dayIndex: number; accommodations: Accommodation[] }) {
  const dayColor   = DAY_COLORS[dayIndex % DAY_COLORS.length]
  const stayForDay = getStayForDay(accommodations, day.date)
  const checkInDay = getCheckInForDay(accommodations, day.date)
  const checkOutDay = getCheckOutForDay(accommodations, day.date)
  // Día de cambio de hotel: el check-in (tarde) es posterior al checkout
  // (mañana) — mismo criterio que DayColumn (Ronda J).
  const transitionDay = !!(checkInDay && checkOutDay)

  const weekday = day.date ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short' }) : `D${day.day_number}`
  const dayNum  = day.date ? new Date(day.date + 'T00:00:00').getDate() : null
  const dateLabel = day.date ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) : `Día ${day.day_number}`

  return (
    <div className="bg-surface rounded-2xl shadow-card overflow-hidden">
      {/* Accent top line */}
      <div className="h-[3px]" style={{ background: dayColor }} />

      {/* Header */}
      <div className="flex items-center gap-3.5 px-4 py-3.5">
        <div className="flex-shrink-0 w-10 text-center">
          <p className="text-[9px] font-bold uppercase tracking-widest capitalize leading-none mb-0.5" style={{ color: dayColor }}>{weekday}</p>
          <p className="text-[26px] font-bold text-ink leading-none tabular-nums">{dayNum ?? day.day_number}</p>
        </div>
        <div className="w-px self-stretch bg-ink/[0.08] flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-ink capitalize leading-snug">{dateLabel}</p>
          {day.title && (
            <p className="text-[11px] font-medium text-ink-muted mt-0.5">{day.title}</p>
          )}
          <p className="text-[11px] text-ink-faint mt-0.5">{day.places.length} {day.places.length === 1 ? 'parada' : 'paradas'}</p>
        </div>
      </div>

      {/* Body */}
      <div className="px-4 pb-4 pt-1">
        {/* Check-in compact banner — arriba solo si NO es día de cambio de
            hotel (si lo es, va después de la lista: ver más abajo). */}
        {checkInDay && !transitionDay && <CheckInBanner accommodation={checkInDay} />}

        {/* Hotel as first timeline item on stay/checkout days */}
        {(stayForDay || checkOutDay) && (
          <div className="relative">
            {(day.places.length > 0) && (
              <div className="absolute left-4 top-4 bottom-0 w-0.5 rounded-full" style={{ background: `${dayColor}30` }} />
            )}
            <HotelReadOnly a={(checkOutDay ?? stayForDay)!} dayColor={dayColor} isCheckOut={!!checkOutDay} />
          </div>
        )}

        {/* Place list */}
        {day.places.length === 0 && !stayForDay && !checkOutDay ? (
          <div className="flex flex-col items-center justify-center py-8 rounded-xl border border-dashed border-ink/[0.10] bg-surface-muted/40">
            <p className="text-[12px] font-medium text-ink-faint">Sin actividades</p>
          </div>
        ) : (
          <div className="relative">
            {/* Timeline line */}
            {day.places.length > 0 && (
              <div className="absolute left-4 top-4 bottom-4 w-0.5 rounded-full z-0" style={{ background: `${dayColor}30` }} />
            )}
            <div className="space-y-3">
              {day.places.map((place: Place, index: number) => {
                const catCfg = CATEGORY_CONFIG[place.category]
                const Icon   = catCfg.icon
                return (
                  <div key={place.id} className="flex items-start gap-3">
                    {/* Timeline dot */}
                    <div className="flex-shrink-0 pt-3 flex flex-col items-center">
                      <div className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ring-[3px] ring-surface" style={{ background: dayColor }}>
                        <span className="text-[11px] font-bold text-white leading-none">{index + 1}</span>
                      </div>
                    </div>
                    {/* Card */}
                    <div className="flex-1 min-w-0 bg-surface rounded-2xl overflow-hidden border border-ink/[0.07] shadow-sm">
                      <div className="flex min-h-[76px]">
                        {place.photo_url ? (
                          <div className="flex-shrink-0 w-[88px] relative overflow-hidden">
                            <img src={place.photo_url} alt={place.title} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                          </div>
                        ) : (
                          <div className="flex-shrink-0 w-1.5 self-stretch" style={{ background: dayColor }} />
                        )}
                        <div className="flex-1 min-w-0 px-3.5 py-3 space-y-1">
                          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${catCfg.bg} ${catCfg.text}`}>
                            <Icon size={9} />{catCfg.label}
                          </span>
                          <p className="text-[14px] font-bold text-ink leading-snug">{place.title}</p>
                          {place.address && (
                            <div className="flex items-center gap-1">
                              <MapPin size={10} className="text-ink-faint flex-shrink-0" />
                              <p className="text-[11px] text-ink-faint truncate">{place.address}</p>
                            </div>
                          )}
                          {place.notes && (
                            <p className="text-[11px] text-ink-muted leading-relaxed line-clamp-2">{place.notes}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Check-in de la tarde en día de cambio de hotel — después del
            checkout de la mañana y de las paradas del día. */}
        {checkInDay && transitionDay && <CheckInBanner accommodation={checkInDay} />}
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function ShareTripPage({ params }: { params: { token: string } }) {
  const trip = await getTripCached(params.token)
  if (!trip) notFound()

  const [itinerary, accommodations] = await Promise.all([
    getTripItinerary(trip.id),
    getTripAccommodations(trip.id).catch(() => []),
  ])

  const cityList  = trip.destinations.map(d => d.city).filter(Boolean).join(' · ')
  const duration  = trip.start_date && trip.end_date ? getDuration(trip.start_date, trip.end_date) : null
  const destCount = trip.destinations.length

  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Hero header */}
      <div className="relative" style={{ height: 220 }}>
        {trip.cover_url ? (
          <img src={trip.cover_url} alt={trip.title} className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-brand-300 via-brand-400 to-brand-500" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />

        {/* Top bar */}
        <div className="absolute top-0 left-0 right-0 px-4 pt-4 flex items-center justify-between">
          <TabiLogo dark size="sm" />
          <Link href="/login" className="text-[11px] font-semibold text-white/80 hover:text-white bg-white/10 backdrop-blur-sm px-3 py-1.5 rounded-full border border-white/20 transition-colors">
            Crear mi viaje →
          </Link>
        </div>

        {/* Bottom info */}
        <div className="absolute bottom-0 left-0 right-0 px-4 pb-4">
          <h1 className="font-display text-xl md:text-2xl text-white font-bold leading-snug text-balance mb-2">
            {trip.title}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {duration && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/75 bg-white/10 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-white/10">
                <Calendar size={9} />
                {duration} {duration === 1 ? 'día' : 'días'}
              </span>
            )}
            {destCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/75 bg-white/10 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-white/10">
                <MapPin size={9} />
                {cityList}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Itinerary */}
      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        {itinerary.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-sm text-ink-faint">Este itinerario no tiene días aún.</p>
          </div>
        ) : (
          itinerary.map((day, index) => (
            <ReadOnlyDayCard key={day.id} day={day} dayIndex={index} accommodations={accommodations} />
          ))
        )}

        {/* CTA footer */}
        <div className="bg-surface rounded-2xl border border-ink/[0.07] shadow-card p-6 text-center space-y-3">
          <p className="font-display text-lg font-bold text-ink">¿Quieres planificar así tu viaje?</p>
          <p className="text-sm text-ink-muted">Tabi es gratis. Crea tu cuenta en menos de 2 minutos.</p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 bg-brand-400 hover:bg-brand-500 text-white font-semibold px-6 py-3 rounded-2xl text-sm transition-colors shadow-[0_4px_14px_rgba(255,107,107,0.35)]"
          >
            Empezar gratis →
          </Link>
        </div>

        <p className="text-center text-[11px] text-ink-faint pb-4">Compartido con Tabi · tabi.app</p>
      </div>
    </div>
  )
}
