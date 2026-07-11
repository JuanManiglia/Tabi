import { notFound } from 'next/navigation'
import { getTripById } from '@/lib/trips/queries'
import { getTripItinerary } from '@/lib/trips/places'
import { getTripAccommodations } from '@/lib/trips/accommodations-server'
import { getTripFlights } from '@/lib/trips/flights-server'
import { PrintToolbar } from './AutoPrint'

// Printable itinerary — lives OUTSIDE the (app) route group on purpose so the
// AppShell (sidebar / bottom nav) never reaches the printer. Auth still holds:
// the middleware gates /trips/* and RLS scopes the queries.

export const dynamic = 'force-dynamic'

const CATEGORY_LABELS: Record<string, string> = {
  attraction: 'Atracción', nature: 'Naturaleza', food: 'Comida', hotel: 'Hotel',
  transport: 'Transporte', event: 'Evento', shopping: 'Compras',
  nightlife: 'Vida nocturna', sport: 'Deporte', wellness: 'Bienestar', custom: 'Otro',
}

const fmtDate = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', opts) : null

export default async function TripPrintPage({ params }: { params: { id: string } }) {
  const [trip, itinerary, accommodations, flights] = await Promise.all([
    getTripById(params.id),
    getTripItinerary(params.id),
    getTripAccommodations(params.id).catch(() => []),
    getTripFlights(params.id).catch(() => []),
  ])
  if (!trip) notFound()

  const range = [
    fmtDate(trip.start_date, { day: 'numeric', month: 'long', year: 'numeric' }),
    fmtDate(trip.end_date,   { day: 'numeric', month: 'long', year: 'numeric' }),
  ].filter(Boolean).join(' — ')
  const destinations = (trip.destinations ?? []).map(d => d.city).filter(Boolean).join(' · ')

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <PrintToolbar />

      <div className="mx-auto max-w-2xl px-8 py-10">
        {/* Header */}
        <header className="mb-8 border-b-2 border-neutral-900 pb-4">
          <h1 className="text-3xl font-bold tracking-tight">{trip.title}</h1>
          <p className="text-sm text-neutral-500 mt-1">
            {[destinations, range].filter(Boolean).join('  ·  ')}
          </p>
        </header>

        {/* Transporte */}
        {flights.length > 0 && (
          <section className="mb-8 break-inside-avoid">
            <h2 className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-2">Transporte</h2>
            {flights.map(f => (
              <div key={f.id} className="flex items-baseline justify-between gap-4 py-1.5 border-b border-neutral-100 text-sm">
                <span className="font-medium">
                  {[f.airline, f.flight_number].filter(Boolean).join(' ') || 'Transporte'}
                  <span className="text-neutral-500 font-normal">
                    {' '}· {f.departure_airport || f.departure_city} → {f.arrival_airport || f.arrival_city}
                  </span>
                </span>
                <span className="text-neutral-500 whitespace-nowrap">
                  {fmtDate(f.departure_date, { day: 'numeric', month: 'short' })}
                  {f.departure_time ? ` · ${f.departure_time.slice(0, 5)}` : ''}
                  {f.confirmation_no ? ` · ${f.confirmation_no}` : ''}
                </span>
              </div>
            ))}
          </section>
        )}

        {/* Hospedaje */}
        {accommodations.length > 0 && (
          <section className="mb-8 break-inside-avoid">
            <h2 className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-2">Hospedaje</h2>
            {accommodations.map(a => (
              <div key={a.id} className="py-1.5 border-b border-neutral-100 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-neutral-500 whitespace-nowrap">
                    {fmtDate(a.check_in_date, { day: 'numeric', month: 'short' })} — {fmtDate(a.check_out_date, { day: 'numeric', month: 'short' })}
                    {a.confirmation_no ? ` · ${a.confirmation_no}` : ''}
                  </span>
                </div>
                {a.address && <p className="text-xs text-neutral-500">{a.address}</p>}
              </div>
            ))}
          </section>
        )}

        {/* Itinerario día a día */}
        {itinerary.map(day => (
          <section key={day.id} className="mb-7 break-inside-avoid">
            <h2 className="text-base font-bold border-b border-neutral-300 pb-1 mb-3 capitalize">
              Día {day.day_number}
              {day.date && <span className="font-normal text-neutral-500"> · {fmtDate(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
              {day.title && <span className="font-normal italic text-neutral-500"> — {day.title}</span>}
            </h2>
            {day.places.length === 0 ? (
              <p className="text-sm text-neutral-400 italic">Día libre</p>
            ) : (
              <ol className="space-y-2.5">
                {day.places.map((p, i) => (
                  <li key={p.id} className="flex gap-3 text-sm">
                    <span className="w-5 h-5 rounded-full bg-neutral-900 text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5 print:bg-transparent print:text-neutral-900 print:border print:border-neutral-900">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium leading-snug">
                        {p.title}
                        <span className="text-neutral-400 font-normal text-xs"> · {CATEGORY_LABELS[p.category] ?? p.category}</span>
                        {p.start_time && <span className="text-neutral-500 font-normal text-xs"> · {p.start_time.slice(0, 5)}</span>}
                        {p.cost != null && <span className="text-neutral-500 font-normal text-xs"> · {p.cost.toLocaleString('es-ES')} {trip.currency ?? ''}</span>}
                      </p>
                      {p.address && <p className="text-xs text-neutral-500 leading-snug">{p.address}</p>}
                      {p.notes && <p className="text-xs text-neutral-600 italic leading-snug mt-0.5">{p.notes}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}

        {trip.notes && (
          <section className="mb-8 break-inside-avoid">
            <h2 className="text-xs font-bold uppercase tracking-widest text-neutral-400 mb-2">Notas del viaje</h2>
            <p className="text-sm whitespace-pre-wrap text-neutral-700">{trip.notes}</p>
          </section>
        )}

        <footer className="pt-6 border-t border-neutral-200 text-xs text-neutral-400">
          Creado con Tabi · tabi-app-six.vercel.app
        </footer>
      </div>

    </div>
  )
}
