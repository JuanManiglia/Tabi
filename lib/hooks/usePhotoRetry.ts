'use client'
import { useCallback, useEffect, useState } from 'react'
import { refreshPlacePhoto } from '@/app/actions/places'

/**
 * Un único reintento por parada y por sesión cuando una foto GUARDADA falla al
 * cargar (photo name de Google caducado, etc. — caso real: "Asakusa
 * Underground" tras el backfill de C4). onError del <img> dispara un
 * refreshPlacePhoto (memoizado + con cuota); si Google devuelve una foto
 * nueva se sustituye en caliente, si no (o si ya se intentó esta sesión) cae
 * a `url: null` para que el llamador renderice el fallback sin foto — nunca
 * deja el <img> roto con el alt encima. Sin bucles: el guard de sessionStorage
 * cubre también el caso de que la foto NUEVA vuelva a fallar.
 */
export function usePhotoRetry(placeId: string | undefined, tripId: string | undefined, initialUrl: string | null) {
  const [url, setUrl] = useState(initialUrl)
  const [failed, setFailed] = useState(false)

  // Si la parada de origen cambia (otra fila reutilizando el mismo hook) o el
  // backfill de C4 la actualiza en otro sitio, seguimos la prop más reciente.
  useEffect(() => {
    setUrl(initialUrl)
    setFailed(false)
  }, [initialUrl])

  const onError = useCallback(() => {
    if (failed || !placeId || !tripId) { setFailed(true); setUrl(null); return }
    const guardKey = `tabi:photoretry:${placeId}`
    try {
      if (sessionStorage.getItem(guardKey)) { setFailed(true); setUrl(null); return }
      sessionStorage.setItem(guardKey, '1')
    } catch { /* sessionStorage no disponible — igual, un solo intento por render */ }

    refreshPlacePhoto(placeId, tripId).then(newUrl => {
      if (newUrl) setUrl(newUrl)
      else { setFailed(true); setUrl(null) }
    }).catch(() => { setFailed(true); setUrl(null) })
  }, [placeId, tripId, failed])

  return { url, onError }
}
