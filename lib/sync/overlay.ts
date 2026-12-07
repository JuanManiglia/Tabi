import type { Op, Row, Snapshot } from './types'

// Vista = snapshot del servidor con la cola local aplicada encima.
// Pura: copia el snapshot y nunca muta las entradas.
export function applyOutbox(snapshot: Snapshot, outbox: Op[]): { view: Snapshot; orphaned: Op[] } {
  const view: Snapshot = { places: [...snapshot.places], trip_days: [...snapshot.trip_days] }
  const orphaned: Op[] = []

  for (const op of outbox) {
    const rows: Row[] = view[op.table]
    const i = rows.findIndex(r => r.id === op.rowId)

    if (op.kind === 'insert') {
      if (i === -1) rows.push({ ...op.row })
      else rows[i] = { ...rows[i], ...op.row }
    } else if (op.kind === 'update') {
      if (i === -1) orphaned.push(op)
      else rows[i] = { ...rows[i], ...op.patch }
    } else if (i !== -1) {
      rows.splice(i, 1)
    }
  }

  return { view, orphaned }
}
