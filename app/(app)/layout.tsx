import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import AppShell from '@/components/layout/AppShell'
import { PageTransition } from '@/components/layout/PageTransition'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('name, avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  return (
    <AppShell
      userEmail={user.email}
      userName={profile?.name ?? undefined}
      userAvatar={profile?.avatar_url ?? undefined}
    >
      <PageTransition>{children}</PageTransition>
    </AppShell>
  )
}
