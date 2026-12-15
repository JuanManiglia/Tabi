// Propuesta de reordenar las paradas de un día cuando llueve.
// Módulo PURO: sin red, sin next/*, sin React. No muta la entrada.

import { isRainyAt, type DayWeather } from './hourly'

export type ReplanStop = {
  id: string
  title: string
  time: string // 'HH:MM' o '--:--' si no tiene hora
  visited: boolean
  setting: 'interior' | 'exterior' | 'mixto' | null // null = no se sabe
  sortOrder: number
  fixed?: boolean // con entrada u hora reservada: no se mueve ni cede su hueco
  // Punto de paso, no visita (una estación, el hotel): no se moja, no se mueve y
  // parte el día en tramos. Lo de antes de coger el tren no se cruza con lo de después.
  anchor?: boolean
  // ¿Está abierto si la visita empieza a esa hora ('HH:MM')? Sin dato, se da por bueno.
  fitsAt?: (time: string) => boolean
  // Dónde está, para no proponer un orden que obligue a cruzar la ciudad dos veces.
  lat?: number | null
  lng?: number | null
}

export type ReplanChange = { id: string; title: string; fromTime: string; toTime: string; sortOrder: number }

export type Replan = {
  swaps: { wetId: string; dryId: string }[] // cada par intercambia hora y orden
  changes: ReplanChange[] // una entrada por parada movida, con su hora y orden NUEVOS
  stillWet: string[] // ids de paradas al aire libre que siguen bajo la lluvia sin pareja posible
  fixedWet: string[] // ids de paradas al aire libre bajo la lluvia que no se tocan por tener hora comprometida
  farWet: string[] // ids que se quedan bajo la lluvia porque cruzarlas alargaba demasiado los traslados
  extraKm: number // traslado de más (o de menos, si es negativo) del orden propuesto, en línea recta
}

// Un cruce no puede añadir más traslado que esto (en línea recta): es más o menos
// un trayecto de metro de ida y otro de vuelta.
export const MAX_EXTRA_KM = 3

function km(a: ReplanStop, b: ReplanStop): number {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return 0
  const dLat = (a.lat - b.lat) * 111.32
  const dLng = (a.lng - b.lng) * 111.32 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(dLat, dLng)
}

// Largo del recorrido del día en el orden dado.
function routeKm(order: ReplanStop[]): number {
  let total = 0
  for (let i = 1; i < order.length; i++) total += km(order[i - 1], order[i])
  return total
}

// Minutos desde medianoche, o null si la hora no es válida ('--:--', '25:00'…)
function minutesOf(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!m) return null
  const h = parseInt(m[1], 10)
  const min = parseInt(m[2], 10)
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

// Menor número = se intenta colocar antes: 'exterior' primero, luego 'mixto', luego null
function wetPriority(setting: ReplanStop['setting']): number {
  if (setting === 'exterior') return 0
  if (setting === 'mixto') return 1
  return 2
}

type Timed = { stop: ReplanStop; min: number; leg: number }

export function proposeReplan(stops: ReplanStop[], day: DayWeather): Replan | null {
  // Tramo de cada parada: sube en cada punto de paso, siguiendo el orden del día.
  const legOf = new Map<string, number>()
  let leg = 0
  for (const stop of [...stops].sort((x, y) => x.sortOrder - y.sortOrder)) {
    if (stop.anchor) leg++
    else legOf.set(stop.id, leg)
  }

  const timed: Timed[] = []
  for (const stop of stops) {
    if (stop.visited || stop.anchor) continue
    const min = minutesOf(stop.time)
    if (min === null) continue
    timed.push({ stop, min, leg: legOf.get(stop.id) ?? 0 })
  }

  const wet: Timed[] = []
  const interior: Timed[] = []
  const mixto: Timed[] = []
  const fixedWet: string[] = []
  for (const t of timed) {
    const rainy = isRainyAt(day, t.stop.time)
    if (t.stop.fixed) {
      if (rainy && t.stop.setting !== 'interior') fixedWet.push(t.stop.id)
      continue
    }
    if (rainy) {
      if (t.stop.setting !== 'interior') wet.push(t)
    } else if (t.stop.setting === 'interior') {
      interior.push(t)
    } else if (t.stop.setting === 'mixto') {
      mixto.push(t)
    }
  }
  if (wet.length === 0) return null

  wet.sort((a, b) =>
    wetPriority(a.stop.setting) - wetPriority(b.stop.setting) ||
    a.min - b.min ||
    a.stop.sortOrder - b.stop.sortOrder)

  // Orden del día sobre el que se van probando los cruces (todas las paradas).
  const order = [...stops].sort((x, y) => x.sortOrder - y.sortOrder)
  const swappedKm = (x: ReplanStop, y: ReplanStop) => {
    const next = order.map(o => (o.id === x.id ? y : o.id === y.id ? x : o))
    return routeKm(next) - routeKm(order)
  }

  // Refugio libre para cruzar con `w`: las dos tienen que estar abiertas a la hora
  // de la otra y el cruce no puede alargar demasiado los traslados. Entre los que
  // valen, el que menos traslado añade; en empate, el más cercano en hora y luego
  // el de menor sortOrder. `far` avisa de que había refugio pero quedaba lejos.
  function pick(pool: Timed[], used: Set<string>, w: Timed): { best: Timed | null; extra: number; far: boolean } {
    let best: Timed | null = null
    let bestExtra = Infinity
    let bestDist = Infinity
    let far = false
    for (const c of pool) {
      if (used.has(c.stop.id) || c.leg !== w.leg) continue
      if (w.stop.fitsAt?.(c.stop.time) === false || c.stop.fitsAt?.(w.stop.time) === false) continue
      const extra = swappedKm(w.stop, c.stop)
      if (extra > MAX_EXTRA_KM) { far = true; continue }
      const dist = Math.abs(c.min - w.min)
      const better = extra < bestExtra - 0.05
        || (Math.abs(extra - bestExtra) <= 0.05 && (dist < bestDist || (dist === bestDist && best !== null && c.stop.sortOrder < best.stop.sortOrder)))
      if (best === null || better) {
        best = c
        bestExtra = extra
        bestDist = dist
      }
    }
    return { best, extra: best ? bestExtra : 0, far }
  }

  const used = new Set<string>()
  const swaps: Replan['swaps'] = []
  const changes: ReplanChange[] = []
  const stillWet: string[] = []
  const farWet: string[] = []
  let extraKm = 0

  for (const w of wet) {
    // Las 'mixto' solo valen cuando ya no queda ninguna 'interior' que sirva
    const inside = pick(interior, used, w)
    const found = inside.best ? inside : pick(mixto, used, w)
    const dry = found.best
    if (!dry) {
      if (inside.far || found.far) farWet.push(w.stop.id)
      else stillWet.push(w.stop.id)
      continue
    }
    used.add(w.stop.id)
    used.add(dry.stop.id)
    extraKm += found.extra
    const i = order.findIndex(o => o.id === w.stop.id)
    const j = order.findIndex(o => o.id === dry.stop.id)
    order[i] = dry.stop
    order[j] = w.stop
    swaps.push({ wetId: w.stop.id, dryId: dry.stop.id })
    changes.push(
      { id: w.stop.id, title: w.stop.title, fromTime: w.stop.time, toTime: dry.stop.time, sortOrder: dry.stop.sortOrder },
      { id: dry.stop.id, title: dry.stop.title, fromTime: dry.stop.time, toTime: w.stop.time, sortOrder: w.stop.sortOrder },
    )
  }

  if (swaps.length === 0) return null
  return { swaps, changes, stillWet, fixedWet, farWet, extraKm }
}
