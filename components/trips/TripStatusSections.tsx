import { type TripWithStatus } from '@/lib/trips/queries'
import { TripCard } from './TripCard'

export function TripStatusSections({ trips }: { trips: TripWithStatus[] }) {
  const active = trips.filter(t => t.status === 'active')
  const planning = trips.filter(t => t.status === 'planning')
  const past = trips.filter(t => t.status === 'past')

  const Section = ({ title, items }: { title: string; items: TripWithStatus[] }) => {
    if (items.length === 0) return null
    return (
      <section>
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">{title}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.map(trip => <TripCard key={trip.id} trip={trip} />)}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      <Section title="En curso" items={active} />
      <Section title="Próximos" items={planning} />
      <Section title="Pasados" items={past} />
    </div>
  )
}
