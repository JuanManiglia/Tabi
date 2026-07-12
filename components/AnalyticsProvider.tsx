'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { identify, trackPageview } from '@/lib/analytics'

// Vincula el distinct_id a la sesión de Supabase y registra una pageview por
// navegación (App Router no recarga la página). No renderiza nada.
export function AnalyticsProvider() {
  const pathname = usePathname()

  useEffect(() => {
    let alive = true
    createClient().auth.getUser()
      .then(({ data }) => { if (alive) identify(data.user?.id ?? null) })
      .catch(() => { /* anónimo */ })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    trackPageview()
  }, [pathname])

  return null
}
