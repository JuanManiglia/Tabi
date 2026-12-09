// Qué paradas de un día tienen hora comprometida (entrada, visita guiada, mesa
// reservada) y por tanto no deben moverse solas. Módulo PURO.

export type FixedStop = { id: string; title: string; time: string } // time 'HH:MM' o '--:--'
export type FixedBooking = { kind: string; title: string; date: string | null; time: string | null }

const TIMED_KINDS = new Set(['ticket', 'tour', 'restaurant'])

// Minúsculas, sin acentos ni signos, para comparar nombres escritos a mano.
function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

function sameName(a: string, b: string): boolean {
  const x = normalize(a)
  const y = normalize(b)
  // Nombres muy cortos darían coincidencias falsas ("bar" dentro de "barrio").
  if (x.length < 4 || y.length < 4) return x === y && x !== ''
  return x.includes(y) || y.includes(x)
}

// Una parada es fija si tiene un archivo adjunto (su entrada) o si una reserva
// con hora de ese mismo día coincide con ella por nombre o por hora exacta.
export function fixedStopIds(
  stops: FixedStop[],
  date: string | null,
  bookings: FixedBooking[],
  stopIdsWithFiles: ReadonlySet<string>,
): Set<string> {
  const fixed = new Set<string>()
  const today = date ? bookings.filter(b => b.date === date && TIMED_KINDS.has(b.kind)) : []
  for (const stop of stops) {
    if (stopIdsWithFiles.has(stop.id)) { fixed.add(stop.id); continue }
    for (const b of today) {
      const byTime = b.time !== null && stop.time !== '--:--' && b.time.slice(0, 5) === stop.time
      if (byTime || sameName(stop.title, b.title)) { fixed.add(stop.id); break }
    }
  }
  return fixed
}
