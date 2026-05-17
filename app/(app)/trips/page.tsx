import { getTrips } from '@/lib/trips/queries'
import { HeroTrip } from '@/components/trips/HeroTrip'
import { TripGrid } from '@/components/trips/TripGrid'
import { EmptyState } from '@/components/trips/EmptyState'
import { DashboardHeader } from '@/components/trips/DashboardHeader'

export default async function TripsPage() {
  const trips = await getTrips()

  if (trips.length === 0) {
    return (
      <div className="px-4 py-8 md:px-8 space-y-8">
        <DashboardHeader tripCount={0} />
        <EmptyState />
      </div>
    )
  }

  const upcoming  = trips.find(t => t.status === 'active' || t.status === 'planning')
  const heroTrip  = upcoming ?? trips[0]
  const restTrips = trips.filter(t => t.id !== heroTrip.id)

  return (
    <div className="px-4 py-8 md:px-8 space-y-6">
      <DashboardHeader tripCount={trips.length} />

      {/* Featured trip */}
      <HeroTrip trip={heroTrip} />

      {/* Rest */}
      {restTrips.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-ink-faint uppercase tracking-widest">
            Todos los viajes
          </h2>
          <TripGrid trips={restTrips} />
        </section>
      )}
    </div>
  )
}
