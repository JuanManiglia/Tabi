import { getTripById } from '@/lib/trips/queries'
import { notFound } from 'next/navigation'

export default async function TripDetailPage({ params }: { params: { id: string } }) {
  const trip = await getTripById(params.id)
  if (!trip) notFound()

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">{trip.title}</h1>
      <p className="text-slate-500">Itinerario — disponible en Plan 2</p>
    </div>
  )
}
