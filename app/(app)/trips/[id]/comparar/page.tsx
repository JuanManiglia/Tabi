import { notFound, redirect } from 'next/navigation'
import { getTripById } from '@/lib/trips/queries'
import { getTripItinerary } from '@/lib/trips/places'
import { getTripCollaborators } from '@/lib/trips/collaborators-server'
import { createClient } from '@/lib/supabase/server'
import { TripMapsProvider } from '@/components/map/TripMapsProvider'
import { CompareView } from '@/components/compare/CompareView'

// Comparar versiones (Ronda S7): el viaje actual contra un JSON de "Exportar",
// día a día. Solo para quien edita; en pantallas estrechas la vista explica
// por qué no se abre.
export default async function CompareTripPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const [{ data: { user } }, trip, itinerary, collaborators] = await Promise.all([
    supabase.auth.getUser(),
    getTripById(params.id),
    getTripItinerary(params.id),
    getTripCollaborators(params.id).catch(() => []),
  ])
  if (!trip) notFound()

  // Mismo cómputo de rol que la ficha: dueño > colaborador aceptado > viewer.
  const isOwner = !!user && trip.owner_id === user.id
  const role = isOwner
    ? 'owner'
    : (collaborators.find(c => c.user_id === user?.id && c.status === 'accepted')?.role ?? 'viewer')
  // Comparar puede reordenar el día: quien solo mira vuelve a la ficha.
  if (role === 'viewer') redirect(`/trips/${params.id}`)

  return (
    <TripMapsProvider>
      <CompareView trip={trip} itinerary={itinerary} />
    </TripMapsProvider>
  )
}
