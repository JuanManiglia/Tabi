import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ProfileView } from '@/components/profile/ProfileView'
import { getTrips } from '@/lib/trips/queries'

export default async function ProfilePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('name, avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  const trips = await getTrips()

  const countries = new Set(trips.flatMap(t => t.destinations.map(d => d.country).filter(Boolean)))
  const daysPlanned = trips.reduce((sum, t) => {
    if (!t.start_date || !t.end_date) return sum
    return sum + Math.round((new Date(t.end_date + 'T00:00:00').getTime() - new Date(t.start_date + 'T00:00:00').getTime()) / 86400000) + 1
  }, 0)

  return (
    <ProfileView
      name={profile?.name ?? null}
      email={user.email ?? ''}
      avatarUrl={profile?.avatar_url ?? null}
      stats={{ trips: trips.length, countries: countries.size, days: daysPlanned }}
    />
  )
}
