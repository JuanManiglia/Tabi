import { type Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTripByShareToken } from '@/lib/trips/share-server'
import { getTripItinerary } from '@/lib/trips/places'
import { resolveLocale } from '@/lib/i18n-server'
import { RecapView } from '@/components/recap/RecapView'

// Recap público del viaje — misma puerta que /share/[token]: el viaje debe
// estar marcado como público y el token es imposible de adivinar. RLS deja
// leer los lugares de viajes públicos también a visitantes sin sesión.

export const dynamic = 'force-dynamic'

const T = {
  es: {
    fallbackTitle: 'Recap · Tabi',
    descStart: 'Así fue el viaje',
    descThrough: ' por ',
    descEnd: ' — ruta, paradas y momentos, planeado con Tabi.',
  },
  en: {
    fallbackTitle: 'Recap · Tabi',
    descStart: 'A look back at the trip',
    descThrough: ' through ',
    descEnd: ' — route, stops and moments, planned with Tabi.',
  },
} as const

export async function generateMetadata({ params }: { params: { token: string } }): Promise<Metadata> {
  const locale = resolveLocale()
  const t = T[locale]
  const trip = await getTripByShareToken(params.token)
  if (!trip) return { title: t.fallbackTitle }
  const cities = trip.destinations.map(d => d.city).filter(Boolean).join(', ')
  const title = `Recap: ${trip.title} · Tabi`
  const description = `${t.descStart}${cities ? `${t.descThrough}${cities}` : ''}${t.descEnd}`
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

  const locale = resolveLocale()
  const itinerary = await getTripItinerary(trip.id)
  return <RecapView trip={trip} itinerary={itinerary} locale={locale} />
}
