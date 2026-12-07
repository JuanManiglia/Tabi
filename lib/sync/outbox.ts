import type { Op } from './types'

// Añade una op a la cola fusionándola con las pendientes de la misma fila.
// Devuelve un array nuevo; nunca muta la entrada.
export function enqueue(outbox: Op[], op: Op): Op[] {
  if (op.kind === 'update' && Object.keys(op.patch).length === 0) return outbox

  const same = (o: Op) => o.table === op.table && o.rowId === op.rowId
  // Última op pendiente de esa fila (la cola ya está coalescida, así que es la única relevante)
  let idx = -1
  for (let i = outbox.length - 1; i >= 0; i--) {
    if (same(outbox[i])) { idx = i; break }
  }
  if (idx === -1) return [...outbox, op]

  const prev = outbox[idx]

  if (prev.kind === 'delete') {
    return op.kind === 'insert' ? [...outbox, op] : outbox
  }

  if (op.kind === 'insert') return [...outbox, op]

  if (op.kind === 'update') {
    if (prev.kind === 'update') {
      const merged: Op = { ...prev, patch: { ...prev.patch, ...op.patch }, createdAt: op.createdAt }
      return outbox.map((o, i) => (i === idx ? merged : o))
    }
    if (prev.kind === 'insert') {
      const merged: Op = { ...prev, row: { ...prev.row, ...op.patch }, createdAt: op.createdAt }
      return outbox.map((o, i) => (i === idx ? merged : o))
    }
  }

  // op.kind === 'delete'
  if (prev.kind === 'insert') return outbox.filter((_, i) => i !== idx)
  // prev es update: se quita y el delete va al final
  return [...outbox.filter((_, i) => i !== idx), op]
}
