import type { SupabaseClient } from '@supabase/supabase-js'

// Tope diario por usuario de lo que cuesta dinero en las rutas de la app nativa
// (migración 047). Holgado para un viaje normal; corta el abuso, no el uso.
export const DAILY_LIMIT = { card: 200, guide: 200, search: 80, notify: 300, route: 150, review: 10 } as const
export type UsageKind = keyof typeof DAILY_LIMIT

// ¿Puede este usuario gastar `n` unidades más hoy? Anota el consumo si se permite.
// Si la función no existe todavía (migración sin aplicar) o falla, NO bloquea:
// es preferible servir sin límite a dejar la app sin fichas.
export async function allowUsage(sb: SupabaseClient, kind: UsageKind, n: number): Promise<boolean> {
  if (n < 1) return true
  try {
    const { data, error } = await sb.rpc('bump_api_usage', { p_kind: kind, p_n: Math.min(n, 50), p_limit: DAILY_LIMIT[kind] })
    if (error) return true
    return data !== false
  } catch {
    return true
  }
}
