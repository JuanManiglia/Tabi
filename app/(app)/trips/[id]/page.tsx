import { getTripById } from '@/lib/trips/queries'
import { getTripItinerary } from '@/lib/trips/places'
import { getTripAccommodations } from '@/lib/trips/accommodations-server'
import { getWishlistPlaces } from '@/lib/trips/wishlist-server'
import { getTripFlights } from '@/lib/trips/flights-server'
import { getTripDiaryEntries } from '@/lib/trips/diary-server'
import { getTripCollaborators } from '@/lib/trips/collaborators-server'
import { TripDetailView } from '@/components/trips/TripDetailView'
import { notFound } from 'next/navigation'

export default async function TripDetailPage({ params }: { params: { id: string } }) {
  const [trip, itinerary, accommodations, wishlist, flights, diary, collaborators] = await Promise.all([
    getTripById(params.id),
    getTripItinerary(params.id),
    getTripAccommodations(params.id).catch(() => []),
    getWishlistPlaces(params.id).catch(() => []),
    getTripFlights(params.id).catch(() => []),
    getTripDiaryEntries(params.id).catch(() => []),
    getTripCollaborators(params.id).catch(() => []),
  ])
  if (!trip) notFound()

  return (
    <TripDetailView
      trip={trip}
      itinerary={itinerary}
      initialStays={accommodations}
      initialWishlist={wishlist}
      initialFlights={flights}
      initialDiary={diary}
      initialCollaborators={collaborators}
    />
  )
}
