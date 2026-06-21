import { getTripById } from '@/lib/trips/queries'
import { getTripItinerary } from '@/lib/trips/places'
import { getTripAccommodations } from '@/lib/trips/accommodations-server'
import { getWishlistPlaces } from '@/lib/trips/wishlist-server'
import { getTripFlights } from '@/lib/trips/flights-server'
import { getTripDiaryEntries } from '@/lib/trips/diary-server'
import { getTripCollaborators } from '@/lib/trips/collaborators-server'
import { TripDetailView } from '@/components/trips/TripDetailView'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveSubscription } from '@/lib/subscriptions/server'
import { placesPerTripFor, TIERS } from '@/lib/subscriptions/tiers'
import { notFound } from 'next/navigation'

export default async function TripDetailPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const [{ data: { user } }, trip, itinerary, accommodations, wishlist, flights, diary, collaborators] = await Promise.all([
    supabase.auth.getUser(),
    getTripById(params.id),
    getTripItinerary(params.id),
    getTripAccommodations(params.id).catch(() => []),
    getWishlistPlaces(params.id).catch(() => []),
    getTripFlights(params.id).catch(() => []),
    getTripDiaryEntries(params.id).catch(() => []),
    getTripCollaborators(params.id).catch(() => []),
  ])
  if (!trip) notFound()

  // Resolve the effective places-per-trip cap so the itinerary can show a live
  // quota indicator (Free = 15 or 50 if opted-in; Pro/Agency = unlimited).
  const eff = user ? await getEffectiveSubscription(user.id).catch(() => null) : null
  const placesLimit = eff ? placesPerTripFor(eff.tier, !!trip.opt_in_explore) : TIERS.free.placesPerTrip

  return (
    <TripDetailView
      trip={trip}
      itinerary={itinerary}
      initialStays={accommodations}
      initialWishlist={wishlist}
      initialFlights={flights}
      initialDiary={diary}
      initialCollaborators={collaborators}
      placesLimit={placesLimit}
    />
  )
}
