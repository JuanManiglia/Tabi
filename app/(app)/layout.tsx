import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AppShell from '@/components/layout/AppShell'
import { PageTransition } from '@/components/layout/PageTransition'
import { getEffectiveSubscription } from '@/lib/subscriptions/server'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  // El middleware ya ejecutó getUser() (valida el token contra Supabase y
  // refresca la cookie) en este mismo request antes de llegar aquí, así que
  // repetir getUser() sería una segunda vuelta de red en el camino crítico del
  // arranque en frío. Leemos la sesión desde la cookie (local, sin red). La
  // barrera de seguridad real es el middleware + RLS en cada query.
  const { data: { session } } = await supabase.auth.getSession()
  const user = session?.user
  if (!user) redirect('/login')

  const [{ data: profile }, sub] = await Promise.all([
    supabase.from('users').select('name, avatar_url').eq('id', user.id).maybeSingle(),
    getEffectiveSubscription(user.id),
  ])

  return (
    <AppShell
      userEmail={user.email}
      userName={profile?.name ?? undefined}
      userAvatar={profile?.avatar_url ?? undefined}
      tier={sub.tier}
      proUnlockUntil={sub.proUnlockUntil}
    >
      <PageTransition>{children}</PageTransition>
    </AppShell>
  )
}
