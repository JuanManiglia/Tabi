import { createClient } from '@/lib/supabase/server'

const DEMO_TRIP = {
  title: 'Tokyo 5 Días — Demo',
  start_date: null,
  end_date: null,
  currency: 'JPY',
}

const DEMO_DESTINATIONS = [
  { city: 'Tokyo', country: 'Japan', sort_order: 0 },
]

const DEMO_DAYS = [
  { day_number: 1, title: 'Llegada + Shinjuku' },
  { day_number: 2, title: 'Asakusa + Akihabara' },
  { day_number: 3, title: 'Harajuku + Shibuya' },
  { day_number: 4, title: 'Odaiba + Roppongi' },
  { day_number: 5, title: 'TeamLab + Despedida' },
]

export async function seedDemoTrip(userId: string) {
  const supabase = await createClient()

  // Verificar si ya tiene viaje de demo
  const { data: existing } = await supabase
    .from('trips')
    .select('id')
    .eq('owner_id', userId)
    .eq('title', DEMO_TRIP.title)
    .maybeSingle()

  if (existing) return

  const { data: trip } = await supabase
    .from('trips')
    .insert({ ...DEMO_TRIP, owner_id: userId })
    .select()
    .single()

  if (!trip) return

  await supabase.from('trip_destinations').insert(
    DEMO_DESTINATIONS.map(d => ({ ...d, trip_id: trip.id }))
  )

  await supabase.from('trip_days').insert(
    DEMO_DAYS.map(d => ({ ...d, trip_id: trip.id, date: null }))
  )
}
