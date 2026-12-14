// Avisos del grupo en vivo: compara dos fotos de las paradas del viaje y dice
// qué merece enseñarse al usuario. Puro: sin React ni Supabase.

export type LiveStop = {
  id: string
  title: string
  visited: boolean
  visitedBy: string | null
  time: string | null
  sortOrder: number
}

export type Notice =
  | { kind: 'visited'; stopId: string; title: string; by: string | null; nextTitle: string | null }
  // Cambió el orden o la hora de paradas pendientes, o se añadió/quitó alguna.
  | { kind: 'plan' }

const bySort = (a: LiveStop, b: LiveStop) => a.sortOrder - b.sortOrder

export function diffNotices(prev: LiveStop[], next: LiveStop[], opts: { meId: string | null }): Notice[] {
  // Primera carga: nada con qué comparar, y avisar de todo sería ruido.
  if (prev.length === 0) return []

  const before = new Map(prev.map(s => [s.id, s]))
  const nextPending = next.filter(s => !s.visited).sort(bySort)
  const notices: Notice[] = []

  for (const s of [...next].sort(bySort)) {
    const old = before.get(s.id)
    if (!old || old.visited || !s.visited) continue
    // Lo que marco yo no es noticia para mí.
    if (opts.meId != null && s.visitedBy === opts.meId) continue
    notices.push({ kind: 'visited', stopId: s.id, title: s.title, by: s.visitedBy, nextTitle: nextPending[0]?.title ?? null })
  }

  // Plan: solo cuenta lo pendiente, así marcar visitado no lo dispara.
  const after = new Map(next.map(s => [s.id, s]))
  const prevPending = prev.filter(s => !s.visited && !after.get(s.id)?.visited).sort(bySort)
  let changed = prevPending.length !== nextPending.length
  if (!changed) {
    changed = prevPending.some((s, i) => s.id !== nextPending[i].id || s.time !== nextPending[i].time)
  }
  if (changed) notices.push({ kind: 'plan' })

  return notices
}
