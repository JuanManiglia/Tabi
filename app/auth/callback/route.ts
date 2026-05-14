import { createClient } from '@/lib/supabase/server'
import { seedDemoTrip } from '@/lib/demo/seed'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      try {
        await seedDemoTrip(data.user.id)
      } catch (e) {
        console.error('[seedDemoTrip] failed, continuing:', e)
      }
      return NextResponse.redirect(`${origin}/trips`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=oauth_failed`)
}
