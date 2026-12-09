// Horas de dos paradas vecinas cuando intercambian su puesto en el día.
// Módulo PURO: sin red, sin React. No muta la entrada.
//
// Idea: el día conserva su ritmo. La que sube empieza donde empezaba la otra; la
// que baja empieza cuando la primera termina, respetando el hueco que había
// entre ambas. Cada una conserva su duración.

export type RetimeStop = {
  time: string // 'HH:MM' o '--:--' si no tiene hora
  endTime: string | null // 'HH:MM'
  durationMin: number | null
}

export type RetimePatch = { start_time: string; end_time?: string }

const DAY_END = 23 * 60 + 59

function minutesOf(time: string | null): number | null {
  const m = time ? /^(\d{1,2}):(\d{2})/.exec(time) : null
  if (!m) return null
  const h = parseInt(m[1], 10)
  const min = parseInt(m[2], 10)
  return h > 23 || min > 59 ? null : h * 60 + min
}

const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00`

// Duración conocida de una parada: por su hora de fin o, si no, por su duración estimada.
function durationOf(stop: RetimeStop, start: number): number | null {
  const end = minutesOf(stop.endTime)
  if (end !== null && end > start) return end - start
  return stop.durationMin !== null && stop.durationMin > 0 ? stop.durationMin : null
}

function patch(stop: RetimeStop, start: number, duration: number | null): RetimePatch {
  // La hora de fin solo se reescribe si la parada ya tenía una.
  if (stop.endTime !== null && duration !== null) return { start_time: clock(start), end_time: clock(start + duration) }
  return { start_time: clock(start) }
}

// `upper` es la que estaba antes en el día y `lower` la que estaba después; tras
// el cambio, `lower` va primero. Devuelve null si no hay nada que tocar: solo se
// recalcula cuando las dos tienen hora.
export function retimeSwap(upper: RetimeStop, lower: RetimeStop): { upper: RetimePatch; lower: RetimePatch } | null {
  const a = minutesOf(upper.time)
  const b = minutesOf(lower.time)
  if (a === null || b === null || a === b) return null

  const first = Math.min(a, b)
  const second = Math.max(a, b)
  const durUpper = durationOf(upper, a)
  const durLower = durationOf(lower, b)

  // Si las horas ya iban al revés que el orden, o falta alguna duración, o no
  // cabe en el día: intercambio simple de horas de inicio.
  let upperStart = second
  if (a < b && durUpper !== null && durLower !== null) {
    const gap = Math.max(0, b - (a + durUpper))
    const candidate = first + durLower + gap
    if (candidate + durUpper <= DAY_END) upperStart = candidate
  }
  if (upperStart + (durUpper ?? 0) > DAY_END || first + (durLower ?? 0) > DAY_END) {
    return { upper: { start_time: clock(second) }, lower: { start_time: clock(first) } }
  }
  return { upper: patch(upper, upperStart, durUpper), lower: patch(lower, first, durLower) }
}
