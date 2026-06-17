import { createClient } from '@/lib/supabase/server'
import { getTrips } from '@/lib/trips/queries'
import { HeroTrip } from '@/components/trips/HeroTrip'
import { TripGrid } from '@/components/trips/TripGrid'
import { EmptyState } from '@/components/trips/EmptyState'
import { DashboardHeader } from '@/components/trips/DashboardHeader'
import { OnboardingBanner } from '@/components/trips/OnboardingBanner'

export default async function TripsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase.from('users').select('name').eq('id', user.id).maybeSingle()
    : { data: null }

  const trips = await getTrips()

  const userName = profile?.name ?? undefined

  if (trips.length === 0) {
    return (
      <div className="px-4 py-8 md:px-8 space-y-8">
        <DashboardHeader trips={[]} userName={userName} />
        <EmptyState />
      </div>
    )
  }

  const upcoming  = trips.find(t => t.status === 'active' || t.status === 'planning')
  const heroTrip  = upcoming ?? trips[0]
  const restTrips = trips.filter(t => t.id !== heroTrip.id)

  return (
    <div className="px-4 py-8 md:px-8 space-y-6">
      <DashboardHeader trips={trips} userName={userName} />

      {/* Onboarding banner — visible until user has 2+ trips or dismisses it */}
      <OnboardingBanner tripCount={trips.length} firstTripId={trips[0]?.id} />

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
