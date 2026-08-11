'use client'
import { useEffect, useState } from 'react'

// Ronda R (R1b) — "navigator.onLine + fallo de fetch real como señal doble"
// (instrucción de team-lead): navigator.onLine por sí solo puede mentir —
// true en un portal cautivo sin internet real, o false en algunos
// navegadores/WebViews que tardan en refrescarlo tras un cambio de red. Se
// combina con un fetch barato y REAL: si CUALQUIERA de los dos dice "sin
// red", se trata como offline — un falso positivo (banner de más) es mucho
// menos malo que un falso negativo (alguien mirando un mapa roto en
// silencio, sin saber por qué).
//
// El propio fetch de sondeo (HEAD a /manifest.json) es GET-only interceptado
// por el service worker — al ser HEAD, el fetch handler de sw.js lo deja
// pasar sin tocar (`if (request.method !== 'GET') return`), así que refleja
// conectividad REAL, no una respuesta servida desde caché.
const PROBE_URL = '/manifest.json'
const PROBE_INTERVAL_MS = 15_000

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(true)

  useEffect(() => {
    let cancelled = false

    const check = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!cancelled) setOnline(false)
        return
      }
      try {
        const res = await fetch(PROBE_URL, { method: 'HEAD', cache: 'no-store' })
        if (!cancelled) setOnline(res.ok)
      } catch {
        if (!cancelled) setOnline(false)
      }
    }

    check()
    const onOnlineEvent  = () => check()
    const onOfflineEvent = () => { if (!cancelled) setOnline(false) }
    window.addEventListener('online', onOnlineEvent)
    window.addEventListener('offline', onOfflineEvent)
    const interval = setInterval(check, PROBE_INTERVAL_MS)

    return () => {
      cancelled = true
      window.removeEventListener('online', onOnlineEvent)
      window.removeEventListener('offline', onOfflineEvent)
      clearInterval(interval)
    }
  }, [])

  return online
}
