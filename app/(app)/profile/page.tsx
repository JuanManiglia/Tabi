import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ProfileView } from '@/components/profile/ProfileView'
import { getTrips } from '@/lib/trips/queries'
import { fetchProgress, reevaluateBadges } from '@/lib/gamification/server'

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

  // Re-evaluate badges on profile load (best-effort, catches missed events)
  try { await reevaluateBadges(user.id) } catch {}
  const progress = await fetchProgress(user.id)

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
      progress={progress ?? undefined}
    />
  )
}
