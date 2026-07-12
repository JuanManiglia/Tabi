import { type Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTripByShareToken } from '@/lib/trips/share-server'
import { getTripItinerary } from '@/lib/trips/places'
import { RecapView } from '@/components/recap/RecapView'

// Recap público del viaje — misma puerta que /share/[token]: el viaje debe
// estar marcado como público y el token es imposible de adivinar. RLS deja
// leer los lugares de viajes públicos también a visitantes sin sesión.

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const trip = await getTripByShareToken(params.token)
  if (!trip) return { title: 'Recap · Tabi' }
  const cities = trip.destinations.map(d => d.city).filter(Boolean).join(', ')
  const title = `Recap: ${trip.title} · Tabi`
  const description = `Así fue el viaje${cities ? ` por ${cities}` : ''} — ruta, paradas y momentos, planeado con Tabi.`
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      ...(trip.cover_url ? { images: [{ url: trip.cover_url }] } : {}),
    },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function RecapPage({ params }: { params: { token: string } }) {
  const trip = await getTripByShareToken(params.token)
  if (!trip) notFound()

  const itinerary = await getTripItinerary(trip.id)
  return <RecapView trip={trip} itinerary={itinerary} />
}
