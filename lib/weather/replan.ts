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
}

export type ReplanChange = { id: string; title: string; fromTime: string; toTime: string; sortOrder: number }

export type Replan = {
  swaps: { wetId: string; dryId: string }[] // cada par intercambia hora y orden
  changes: ReplanChange[] // una entrada por parada movida, con su hora y orden NUEVOS
  stillWet: string[] // ids de paradas al aire libre que siguen bajo la lluvia sin pareja posible
  fixedWet: string[] // ids de paradas al aire libre bajo la lluvia que no se tocan por tener hora comprometida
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

type Timed = { stop: ReplanStop; min: number }

export function proposeReplan(stops: ReplanStop[], day: DayWeather): Replan | null {
  const timed: Timed[] = []
  for (const stop of stops) {
    if (stop.visited) continue
    const min = minutesOf(stop.time)
    if (min === null) continue
    timed.push({ stop, min })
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

  // Refugio libre más cercano en hora; en empate, el de menor sortOrder
  function nearest(pool: Timed[], used: Set<string>, from: number): Timed | null {
    let best: Timed | null = null
    let bestDist = Infinity
    for (const c of pool) {
      if (used.has(c.stop.id)) continue
      const dist = Math.abs(c.min - from)
      if (dist < bestDist || (dist === bestDist && best !== null && c.stop.sortOrder < best.stop.sortOrder)) {
        best = c
        bestDist = dist
      }
    }
    return best
  }

  const used = new Set<string>()
  const swaps: Replan['swaps'] = []
  const changes: ReplanChange[] = []
  const stillWet: string[] = []

  for (const w of wet) {
    // Las 'mixto' solo valen cuando ya no queda ninguna 'interior' libre
    const dry = nearest(interior, used, w.min) ?? nearest(mixto, used, w.min)
    if (!dry) {
      stillWet.push(w.stop.id)
      continue
    }
    used.add(w.stop.id)
    used.add(dry.stop.id)
    swaps.push({ wetId: w.stop.id, dryId: dry.stop.id })
    changes.push(
      { id: w.stop.id, title: w.stop.title, fromTime: w.stop.time, toTime: dry.stop.time, sortOrder: dry.stop.sortOrder },
      { id: dry.stop.id, title: dry.stop.title, fromTime: dry.stop.time, toTime: w.stop.time, sortOrder: w.stop.sortOrder },
    )
  }

  if (swaps.length === 0) return null
  return { swaps, changes, stillWet, fixedWet }
}
