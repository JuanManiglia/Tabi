import { getTripById } from '@/lib/trips/queries'
import { getTripItinerary } from '@/lib/trips/places'
import { getTripAccommodations } from '@/lib/trips/accommodations-server'
import { getWishlistPlaces } from '@/lib/trips/wishlist-server'
import { getTripFlights } from '@/lib/trips/flights-server'
import { getTripDiaryEntries } from '@/lib/trips/diary-server'
import { getTripCollaborators } from '@/lib/trips/collaborators-server'
import { type CollaboratorRole } from '@/lib/trips/collaborators'
import { getTripBookings } from '@/app/actions/bookings'
import { listAllTripAttachments } from '@/app/actions/attachments'
import { TripDetailView } from '@/components/trips/TripDetailView'
import { createClient } from '@/lib/supabase/server'
import { getEffectiveSubscription } from '@/lib/subscriptions/server'
import { placesPerTripFor, TIERS } from '@/lib/subscriptions/tiers'
import { notFound } from 'next/navigation'

export default async function TripDetailPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const [{ data: { user } }, trip, itinerary, accommodations, wishlist, flights, diary, collaborators, bookingsRes, attachmentsRes] = await Promise.all([
    supabase.auth.getUser(),
    getTripById(params.id),
    getTripItinerary(params.id),
    getTripAccommodations(params.id).catch(() => []),
    getWishlistPlaces(params.id).catch(() => []),
    getTripFlights(params.id).catch(() => []),
    getTripDiaryEntries(params.id).catch(() => []),
    getTripCollaborators(params.id).catch(() => []),
    // Ronda S3 — Reservas y Documentos precargados aquí (antes eran las
    // únicas secciones que disparaban su server action al abrirse, 1-3s en
    // frío): .catch nunca tumba la página, degrada a "no disponible" como el
    // resto de bloques de arriba.
    getTripBookings(params.id).catch(() => ({ available: false, bookings: [] })),
    listAllTripAttachments(params.id).catch(() => ({ available: false, attachments: [] })),
  ])
  if (!trip) notFound()

  // Resolve the effective places-per-trip cap so the itinerary can show a live
  // quota indicator (Free = 15 or 50 if opted-in; Pro/Agency = unlimited).
  const eff = user ? await getEffectiveSubscription(user.id).catch(() => null) : null
  const placesLimit = eff ? placesPerTripFor(eff.tier, !!trip.opt_in_explore) : TIERS.free.placesPerTrip

  // Perfil del dueño para la pestaña de personas. Legible por colaboradores
  // gracias a la política users_select_shared (035); si aún no está aplicada,
  // maybeSingle devuelve null y la UI cae al rótulo "Propietario".
  const { data: ownerProfile } = await (supabase as any)
    .from('users')
    .select('name, email, avatar_url')
    .eq('id', trip.owner_id)
    .maybeSingle()

  // Mi rol en el viaje (Ronda I) — el dueño manda; si no, el rol del
  // colaborador ACEPTADO; sin sesión o sin fila de colaborador, 'viewer' por
  // defecto (fail-closed: sin dato de rol, se trata como solo lectura).
  const myRole: 'owner' | CollaboratorRole =
    user && trip.owner_id === user.id
      ? 'owner'
      : (collaborators.find(c => c.user_id === user?.id && c.status === 'accepted')?.role ?? 'viewer')

  return (
    <TripDetailView
      trip={trip}
      itinerary={itinerary}
      initialStays={accommodations}
      initialWishlist={wishlist}
      initialFlights={flights}
      initialDiary={diary}
      initialCollaborators={collaborators}
      initialBookings={bookingsRes.bookings}
      bookingsAvailable={bookingsRes.available}
      initialAttachments={attachmentsRes.attachments}
      attachmentsAvailable={attachmentsRes.available}
      ownerProfile={ownerProfile ?? null}
      placesLimit={placesLimit}
      myRole={myRole}
      viewerId={user?.id ?? null}
    />
  )
}
