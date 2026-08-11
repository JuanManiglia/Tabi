'use client'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { notifyNative } from '@/lib/capacitor'
import { type Place } from '@/lib/trips/places'
import { type TravelMode } from '@/lib/trips/routes'
import { MODE_VERB } from '@/components/itinerary/SegmentConnector'

// Ronda R (R2) — avisos del día: notificaciones LOCALES (sin servidor), solo
// para HOY y solo con "En vivo" (GPS) activado — cero spam, mockup aprobado
// así. Se apoya en la base ya existente: notifyNative (lib/capacitor,
// LocalNotifications con permiso + no-op en web) y el MISMO cronograma en
// vivo que ya pinta TodaySection (estimateArrivals con nowMin/GPS).
//
// LÍMITE HONESTO, documentado a propósito (v1): esto vive en el cliente
// mientras la app está ABIERTA (foreground) o recién en segundo plano
// (WebView todavía vivo). Si Android mata el proceso, no hay más avisos —
// sin un push server no hay forma de despertar la app desde fuera. El
// roadmap nativo (ver memoria project_native_app_roadmap) ya contempla esto
// para cuando haya tracción real; no se resuelve aquí.
//
// notifyNative es no-op en web (isNativeApp() → false) — para no dejar al
// usuario de escritorio/PWA sin NINGÚN feedback (y para poder verificar la
// lógica en headless, donde nunca hay app nativa), cada aviso también
// dispara un toast. En nativo caen los dos; en web solo el toast — mejor
// degradación que el silencio total que tendría notifyNative solo.

export type DayAlertPlace = {
  id: string
  title: string
  lat: number | null
  lng: number | null
}

interface Options {
  tripId: string
  todayIso: string
  /** Solo paradas de HOY sin visitar, en orden. */
  pendingPlaces: DayAlertPlace[]
  nowMin: number
  /** Llegada estimada por el motor (o la hora fija) — mismo `arrivalOf` que ya usa TodaySection. */
  arrivalOf: (placeId: string) => number | null
  /** Minutos de trayecto HACIA cada parada pendiente (aproximado o real —
   *  mismo effectiveSegmentDurations que ya usa TodaySection, más el primer
   *  tramo GPS para la parada ancla). undefined = sin dato, no se avisa. */
  travelMinTo: (placeId: string) => number | undefined
  travelModeTo: (placeId: string) => TravelMode
  /** Hora de cierre (minutos desde medianoche) por id — de la misma caché
   *  compartida (place_hours) que ya usa el aviso ámbar del itinerario. */
  closingByPlaceId: Record<string, number>
  /** "En vivo" (GPS) Y el toggle de Avisos, los dos a la vez. */
  enabled: boolean
}

const LEAVE_WINDOW_MIN   = 5   // "toca salir" se dispara en los últimos 5 min antes del momento de salida
const CLOSING_WINDOW_MIN = 90  // "cierra pronto" se dispara si quedan <90 min y aún no cierra

function fireAlert(title: string, body: string) {
  notifyNative({ title, body })
  toast(title, { description: body })
}

export function useDayAlerts(opts: Options) {
  const { tripId, todayIso, pendingPlaces, nowMin, arrivalOf, travelMinTo, travelModeTo, closingByPlaceId, enabled } = opts

  // "Ya avisado hoy" por tipo+lugar — en sessionStorage (no localStorage: los
  // avisos son de HOY, no tiene sentido que sobrevivan a mañana) para que un
  // remount (navegar a otra pestaña y volver) no dispare un duplicado, pero
  // sí se resetee solo en la siguiente sesión/día.
  const storageKey = `tabi:alerted:${tripId}:${todayIso}`
  const alertedRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(storageKey)
      alertedRef.current = new Set(raw ? (JSON.parse(raw) as string[]) : [])
    } catch { alertedRef.current = new Set() }
  }, [storageKey])

  const markAlerted = (key: string) => {
    alertedRef.current.add(key)
    try { window.sessionStorage.setItem(storageKey, JSON.stringify(Array.from(alertedRef.current))) } catch { /* ignore */ }
  }

  useEffect(() => {
    if (!enabled) return

    for (const p of pendingPlaces) {
      const arrival = arrivalOf(p.id)
      if (arrival == null) continue

      // Aviso 1 — "Toca salir hacia {siguiente}": ventana de 5 min antes del
      // momento en que hay que salir para llegar a la hora que dice el plan.
      const travel = travelMinTo(p.id)
      if (travel != null) {
        const leaveByMin = arrival - travel
        const key1 = `leave:${p.id}`
        if (nowMin >= leaveByMin - LEAVE_WINDOW_MIN && nowMin < leaveByMin && !alertedRef.current.has(key1)) {
          fireAlert(
            `Toca salir hacia ${p.title}`,
            `${travel} min ${MODE_VERB[travelModeTo(p.id)]} · para llegar ~${fmtHM(arrival)} según tu plan`,
          )
          markAlerted(key1)
        }
      }

      // Aviso 2 — "{Lugar} cierra a las {hora}": cierra en <90 min, todavía
      // abierto, y aún no has llegado (parada PENDIENTE por definición aquí).
      const closingMin = closingByPlaceId[p.id]
      if (closingMin != null) {
        const remaining = closingMin - nowMin
        const key2 = `closing:${p.id}`
        if (remaining > 0 && remaining < CLOSING_WINDOW_MIN && !alertedRef.current.has(key2)) {
          const remainingLabel = remaining >= 60 ? `~${Math.round(remaining / 60)}h` : `~${remaining} min`
          const travelLabel = travel != null ? ` · está a ${travel} min ${MODE_VERB[travelModeTo(p.id)]}` : ''
          fireAlert(`${p.title} cierra a las ${fmtHM(closingMin)}`, `Te quedan ${remainingLabel}${travelLabel}`)
          markAlerted(key2)
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, nowMin, pendingPlaces, closingByPlaceId])
}

function fmtHM(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
