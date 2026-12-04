'use client'
import { useState, useEffect, useCallback } from 'react'
import { getCurrentPositionNative, watchPositionNative } from '@/lib/capacitor'

const PREF_KEY = 'tabi:livegps'

/** Redondea a ~110m (mismo bucket() que DirectionsPanel) para que el jitter
 *  del GPS no re-dispare efectos en cascada. */
const bucket = (n: number) => Math.round(n * 1000) / 1000

export interface LiveGpsState {
  /** true si el usuario activó el GPS en vivo (preferencia persistida, compartida entre superficies). */
  enabled: boolean
  /** Posición bucketeada (~110m) — null mientras está apagado o sin fix todavía. */
  position: { lat: number; lng: number } | null
  /** Pide permiso (getCurrentPositionNative) y arranca el watch si se concede. false si se deniega. */
  enable: () => Promise<boolean>
  /** Apaga el watch y borra la preferencia. */
  disable: () => void
}

/**
 * GPS en vivo, opt-in — cada superficie (DayColumn, MobileMapDaySheet) monta
 * su PROPIA instancia de este hook; la preferencia se comparte vía
 * localStorage pero el watch nativo es independiente por instancia. En la
 * práctica solo una superficie está montada a la vez (itinerario XOR mapa),
 * así que no hay doble consumo real de GPS.
 */
export function useLiveGps(): LiveGpsState {
  const [enabled, setEnabled]   = useState(false)
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null)

  useEffect(() => {
    try { setEnabled(window.localStorage.getItem(PREF_KEY) === '1') } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (!enabled) { setPosition(null); return }
    // Ancla de test: una página de debug puede fijar window.__tabiFakeGps =
    // {lat,lng} para verificar visualmente sin depender de un GPS real o de
    // un permiso de navegador headless. Nunca se setea fuera de una página de
    // debug — no-op en producción normal.
    const fake = (window as unknown as { __tabiFakeGps?: { lat: number; lng: number } }).__tabiFakeGps
    if (fake) { setPosition({ lat: bucket(fake.lat), lng: bucket(fake.lng) }); return }
    return watchPositionNative(p => setPosition({ lat: bucket(p.lat), lng: bucket(p.lng) }))
  }, [enabled])

  const enable = useCallback(async () => {
    const fake = (window as unknown as { __tabiFakeGps?: { lat: number; lng: number } }).__tabiFakeGps
    const pos = fake ?? await getCurrentPositionNative()
    if (!pos) return false
    setPosition({ lat: bucket(pos.lat), lng: bucket(pos.lng) })
    setEnabled(true)
    try { window.localStorage.setItem(PREF_KEY, '1') } catch { /* ignore */ }
    return true
  }, [])

  const disable = useCallback(() => {
    setEnabled(false)
    setPosition(null)
    try { window.localStorage.setItem(PREF_KEY, '0') } catch { /* ignore */ }
  }, [])

  return { enabled, position, enable, disable }
}
