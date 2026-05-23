import { getTripById } from '@/lib/trips/queries'
import { notFound } from 'next/navigation'
import { TripSettingsView } from '@/components/trips/TripSettingsView'

export default async function TripSettingsPage({ params }: { params: { id: string } }) {
  const trip = await getTripById(params.id)
  if (!trip) notFound()
  return <TripSettingsView trip={trip} />
}
