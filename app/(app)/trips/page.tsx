import { getTrips } from '@/lib/trips/queries'
import { TripStatusSections } from '@/components/trips/TripStatusSections'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'

export default async function TripsPage() {
  const trips = await getTrips()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Mis viajes</h1>
        <Link href="/trips/new">
          <Button size="sm">+ Nuevo viaje</Button>
        </Link>
      </div>

      {trips.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <p className="text-lg">Ningún viaje todavía</p>
          <p className="text-sm mt-1">Crea tu primer viaje para empezar</p>
        </div>
      ) : (
        <TripStatusSections trips={trips} />
      )}
    </div>
  )
}
