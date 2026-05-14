import Link from 'next/link'
import { type TripWithStatus } from '@/lib/trips/queries'

const STATUS_LABELS = {
  planning: 'Planificando',
  active: 'En curso',
  past: 'Pasado',
}

const STATUS_COLORS = {
  planning: 'bg-blue-100 text-blue-700',
  active: 'bg-green-100 text-green-700',
  past: 'bg-slate-100 text-slate-600',
}

export function TripCard({ trip }: { trip: TripWithStatus }) {
  const cityList = trip.destinations.map(d => d.city).join(', ')
  const dateRange = trip.start_date && trip.end_date
    ? `${new Date(trip.start_date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} — ${new Date(trip.end_date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'Sin fechas'

  return (
    <Link href={`/trips/${trip.id}`}>
      <article className="bg-white rounded-2xl border border-slate-100 overflow-hidden hover:shadow-md transition-shadow">
        <div className="h-36 bg-gradient-to-br from-slate-200 to-slate-300 relative">
          {trip.cover_url && (
            <img src={trip.cover_url} alt={trip.title} className="w-full h-full object-cover" />
          )}
          <span className={`absolute top-3 right-3 text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_COLORS[trip.status]}`}>
            {STATUS_LABELS[trip.status]}
          </span>
        </div>
        <div className="p-4">
          <h3 className="font-semibold text-slate-900">{trip.title}</h3>
          {cityList && <p className="text-sm text-slate-500 mt-0.5">{cityList}</p>}
          <p className="text-xs text-slate-400 mt-1">{dateRange}</p>
        </div>
      </article>
    </Link>
  )
}
