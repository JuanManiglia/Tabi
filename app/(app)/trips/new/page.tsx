import { createTrip } from '@/lib/trips/mutations'
import { TripForm } from '@/components/trips/TripForm'

export default function NewTripPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Nuevo viaje</h1>
      <TripForm action={createTrip} submitLabel="Crear viaje" />
    </div>
  )
}
