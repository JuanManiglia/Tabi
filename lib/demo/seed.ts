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
  const sb = supabase as any

  // Seed the demo at most once per account. If the user has already seen it
  // (and maybe deleted it) or already has trips of their own, never re-create
  // it — the demo should not keep reappearing on every login.
  const { data: profile, error: profileErr } = await sb
    .from('users')
    .select('demo_seeded_at')
    .eq('id', userId)
    .maybeSingle()

  // If the flag column exists and is set, we're done.
  if (!profileErr && profile?.demo_seeded_at) return

  // Does the user already have any trip of their own?
  const { count } = await sb
    .from('trips')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', userId)

  // Mark the demo as handled so it's never offered again (best-effort: the
  // column may not exist yet if the migration hasn't been applied).
  if (!profileErr) {
    await sb.from('users').update({ demo_seeded_at: new Date().toISOString() }).eq('id', userId)
  }

  // Users who already have trips don't need the demo cluttering their list.
  if ((count ?? 0) > 0) return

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
