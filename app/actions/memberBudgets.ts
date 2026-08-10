'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

// Presupuesto POR PERSONA y viaje (Ronda O, migración 036) — antes trips.budget
// era un único número que se asumía "de todos", lo que infracontaba el gasto
// real de cada colaborador. Cada miembro lleva el suyo en trip_member_budgets;
// "Mi gasto" mide contra la fila propia, "Viaje entero" contra la suma (solo
// si todos definieron la suya — ver BudgetTab).

export interface MemberBudget {
  user_id: string
  budget: number
}

/** Presupuestos de TODOS los miembros del viaje — RLS (036) permite a
 *  cualquier miembro (dueño o colaborador aceptado) leerlos todos, hace
 *  falta para la suma grupal condicionada. Best-effort: [] si la tabla
 *  todavía no existe (migración no desplegada) o cualquier otro fallo. */
export async function getTripMemberBudgets(tripId: string): Promise<MemberBudget[]> {
  const supabase = await createClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from('trip_member_budgets')
    .select('user_id, budget')
    .eq('trip_id', tripId)
  if (error) return []
  return (data ?? []) as MemberBudget[]
}

/** Mi presupuesto personal para este viaje — el usuario SIEMPRE se resuelve
 *  server-side (auth.getUser), nunca se confía en un id que venga del
 *  cliente, para que nadie pueda escribir el presupuesto de otro (además de
 *  la RLS `user_id = auth.uid()` de la 036, cinturón y tirantes). `budget:
 *  null` borra la fila — estado "Define tu presupuesto" en la UI. */
export async function upsertMyBudget(tripId: string, budget: number | null): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any
  if (budget == null) {
    const { error } = await sb
      .from('trip_member_budgets')
      .delete()
      .eq('trip_id', tripId)
      .eq('user_id', user.id)
    if (error) throw new Error(error.message)
  } else {
    const { error } = await sb
      .from('trip_member_budgets')
      .upsert({ trip_id: tripId, user_id: user.id, budget }, { onConflict: 'trip_id,user_id' })
    if (error) throw new Error(error.message)
  }
  revalidatePath(`/trips/${tripId}`)
}
