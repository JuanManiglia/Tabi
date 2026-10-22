// Orden de paradas con sort_order FLOAT8: mover una parada = UNA fila con un
// valor fraccional entre sus vecinos (nunca reescribir todo el día si basta una).

export interface OrderedPlace { id: string; sort_order: number }
export interface OrderMove { placeId: string; dayId: string; sortOrder: number }

/** Valor entre dos vecinos: media; al principio `primero - 1`; al final `último + 1`; día vacío 0. */
export function sortOrderBetween(prev: number | null, next: number | null): number {
  if (prev == null && next == null) return 0
  if (prev == null) return (next as number) - 1
  if (next == null) return prev + 1
  return (prev + next) / 2
}

/**
 * Filas a persistir tras colocar `movedId` en su sitio dentro de `finalOrder`
 * (el día YA en su orden final, con la parada movida incluida). Normalmente una
 * sola fila; si los vecinos no dejan hueco (empate, orden incoherente o
 * precisión agotada) cae a reescribir el día entero con índices, solo las filas
 * cuyo valor cambia. `patched` = nuevo sort_order por id, para parchear `items`.
 */
export function repositionMoves(
  dayId: string,
  finalOrder: OrderedPlace[],
  movedId: string,
): { moves: OrderMove[]; patched: Record<string, number> } {
  const idx = finalOrder.findIndex(p => p.id === movedId)
  if (idx === -1) return { moves: [], patched: {} }
  const prev = idx > 0 ? finalOrder[idx - 1].sort_order : null
  const next = idx < finalOrder.length - 1 ? finalOrder[idx + 1].sort_order : null
  const value = sortOrderBetween(prev, next)
  const hasGap = (prev == null || value > prev) && (next == null || value < next)
  if (hasGap) {
    return { moves: [{ placeId: movedId, dayId, sortOrder: value }], patched: { [movedId]: value } }
  }
  const moves: OrderMove[] = []
  const patched: Record<string, number> = {}
  finalOrder.forEach((p, i) => {
    if (p.sort_order !== i || p.id === movedId) {
      moves.push({ placeId: p.id, dayId, sortOrder: i })
      patched[p.id] = i
    }
  })
  return { moves, patched }
}
