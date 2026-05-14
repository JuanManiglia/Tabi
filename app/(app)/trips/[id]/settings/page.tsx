import { getTripById } from '@/lib/trips/queries'
import { updateTrip, deleteTrip } from '@/lib/trips/mutations'
import { TripForm } from '@/components/trips/TripForm'
import { Button } from '@/components/ui/Button'
import { notFound } from 'next/navigation'

export default async function TripSettingsPage({ params }: { params: { id: string } }) {
  const trip = await getTripById(params.id)
  if (!trip) notFound()

  const updateTripWithId = updateTrip.bind(null, params.id)
  const deleteTripWithId = deleteTrip.bind(null, params.id)

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-slate-900">Editar viaje</h1>
      <TripForm action={updateTripWithId} trip={trip} submitLabel="Guardar cambios" />

      <div className="pt-4 border-t border-slate-100">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Zona de peligro</h2>
        <form action={deleteTripWithId}>
          <Button variant="danger" type="submit">Eliminar viaje</Button>
        </form>
      </div>
    </div>
  )
}
