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

// Reservas con hora de ese día que corresponden a la parada: por nombre o por
// hora exacta.
export function matchBookings<B extends FixedBooking>(stop: FixedStop, date: string | null, bookings: B[]): B[] {
  if (!date) return []
  return bookings.filter(b => {
    if (b.date !== date || !TIMED_KINDS.has(b.kind)) return false
    const byTime = b.time !== null && stop.time !== '--:--' && b.time.slice(0, 5) === stop.time
    return byTime || sameName(stop.title, b.title)
  })
}

// Una parada es fija si tiene un archivo adjunto (su entrada) o si le
// corresponde alguna reserva con hora de ese mismo día.
export function fixedStopIds(
  stops: FixedStop[],
  date: string | null,
  bookings: FixedBooking[],
  stopIdsWithFiles: ReadonlySet<string>,
): Set<string> {
  const fixed = new Set<string>()
  for (const stop of stops) {
    if (stopIdsWithFiles.has(stop.id) || matchBookings(stop, date, bookings).length > 0) fixed.add(stop.id)
  }
  return fixed
}
