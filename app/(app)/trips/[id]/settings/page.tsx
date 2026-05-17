import { getTripById } from '@/lib/trips/queries'
import { updateTrip, deleteTrip } from '@/lib/trips/mutations'
import { TripForm } from '@/components/trips/TripForm'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export default async function TripSettingsPage({ params }: { params: { id: string } }) {
  const trip = await getTripById(params.id)
  if (!trip) notFound()

  const updateTripWithId = updateTrip.bind(null, params.id)
  const deleteTripWithId = deleteTrip.bind(null, params.id)

  return (
    <div className="px-4 py-6 md:px-8 md:py-8 max-w-xl">
      <div className="flex items-center gap-3 mb-8">
        <Link
          href={`/trips/${params.id}`}
          className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
          aria-label="Volver al viaje"
        >
          <ArrowLeft size={18} />
        </Link>
        <h1 className="font-display text-display-xs text-ink font-semibold">Editar viaje</h1>
      </div>

      <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-6">
        <TripForm action={updateTripWithId} trip={trip} submitLabel="Guardar cambios" />
      </div>

      <div className="mt-8 p-6 bg-surface rounded-2xl border border-red-100">
        <h2 className="text-sm font-semibold text-red-600 mb-1">Zona de peligro</h2>
        <p className="text-sm text-ink-muted mb-4">Esta acción eliminará el viaje y todos sus datos de forma permanente.</p>
        <form action={deleteTripWithId}>
          <button
            type="submit"
            className="px-4 py-2 bg-red-500 text-white text-sm font-medium rounded-xl hover:bg-red-600 transition-colors"
          >
            Eliminar viaje
          </button>
        </form>
      </div>
    </div>
  )
}
