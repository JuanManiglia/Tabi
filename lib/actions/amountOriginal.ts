// Importe original (Ronda S4, migración 042) — escritura APARTE y best-effort.
// Una columna nueva NUNCA va en el write principal (lección de la 040): sin la
// 042 aplicada esta UPDATE falla sola y el coste ya guardado queda intacto, solo
// se pierde el original que se mostraría en la tarjeta.

import { type AmountOriginal } from '@/lib/currency/convert'

type AmountTable = 'places' | 'accommodations' | 'flights' | 'trip_bookings'

/**
 * `original` undefined = no tocar; null = borrar uno previo; objeto = guardarlo.
 * Devuelve true si quedó escrito (la llamada principal ya tuvo éxito, así que
 * un false no es un error para quien guarda).
 */
export async function writeAmountOriginal(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: any,
  table: AmountTable,
  id: string,
  tripId: string,
  original: AmountOriginal | null | undefined,
): Promise<boolean> {
  if (original === undefined) return false
  try {
    const { error } = await sb
      .from(table)
      .update({ amount_original: original?.amount ?? null, currency_original: original?.currency ?? null })
      .eq('id', id)
      .eq('trip_id', tripId)
    return !error
  } catch {
    return false
  }
}
