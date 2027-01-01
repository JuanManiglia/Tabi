import { autoStayMin } from '@/lib/itinerary/dayPlan'
import { retimeSwap } from '@/lib/itinerary/retime'
import { DEMO_TRIP_ID } from '../../data/demo'
import { notifyGroup } from '../../data/live'
import type { Stop } from '../../data/places'
import { mutate } from '../../data/tripStore'

// Cambios sobre el recorrido de un día (paradas y puntos de guía). Van por la
// cola de siempre, así que funcionan sin cobertura.

const DEFAULT_VIA_STAY_MIN = 30

const changed = (tripId: string) => {
  if (tripId !== DEMO_TRIP_ID) notifyGroup(tripId, 'plan')
}

// Sube o baja un elemento del recorrido cambiándolo por su vecino.
export function moveInRoute(tripId: string, route: Stop[], id: string, dir: -1 | 1) {
  const i = route.findIndex(s => s.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= route.length) return
  const order = [...route]
  order[i] = route[j]
  order[j] = route[i]
  const upper = route[Math.min(i, j)]
  const lower = route[Math.max(i, j)]
  // Solo se cruzan las horas si las dos son fijas; las calculadas se recolocan solas.
  const times = upper.pinned && lower.pinned ? retimeSwap(upper, lower) : null
  // Se renumera el día entero: el orden guardado puede venir repetido o con huecos.
  order.forEach((s, k) => {
    const retimed = times ? (s.id === upper.id ? times.upper : s.id === lower.id ? times.lower : null) : null
    if (retimed || s.sortOrder !== k) mutate(tripId, { table: 'places', rowId: s.id, kind: 'update', patch: { ...(retimed ?? {}), sort_order: k } })
  })
  changed(tripId)
}

export function convertToStop(tripId: string, via: Stop) {
  const stay = via.category && via.category !== 'custom' ? autoStayMin(via.title, via.category) : DEFAULT_VIA_STAY_MIN
  mutate(tripId, { table: 'places', rowId: via.id, kind: 'update', patch: { is_via: false, duration_min: stay } })
  changed(tripId)
}

export function removeFromRoute(tripId: string, id: string) {
  mutate(tripId, { table: 'places', rowId: id, kind: 'delete' })
  changed(tripId)
}
