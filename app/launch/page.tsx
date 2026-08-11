'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { TabiLoader } from '@/components/brand/TabiLoader'

/**
 * Pantalla de arranque de la APK. La APK abre AQUÍ (capacitor.config server.url)
 * en vez de directamente en /trips. Es una ruta estática mínima: no toca el
 * servidor de auth, así que pinta al instante y el splash nativo se puede quitar
 * enseguida, revelando la maleta animada en 1-2s en vez de una imagen congelada
 * 10-15s. En cuanto monta, salta a /trips; el middleware redirige a /login si no
 * hay sesión. En la web es una pantalla de transición igual de válida.
 */
export default function LaunchPage() {
  const router = useRouter()

  useEffect(() => {
    // Esta ruta ES la intro de marca, así que evitamos que NativeIntro se
    // superponga con una segunda maleta en /trips.
    try { sessionStorage.setItem('tabi-intro-shown', '1') } catch { /* modo privado */ }
    // Entramos a la app. El middleware manda a /login si no hay sesión.
    router.replace('/trips')
    // Ronda R (R1a) — red de seguridad offline: router.replace() es un
    // soft-nav (fetch RSC interno de Next) que el service worker NO
    // intercepta a propósito (mismo pathname que una navegación completa,
    // pero payload distinto — cachearlo mal rompería la hidratación, ver
    // public/sw.js). Sin red, ese fetch simplemente falla y nos quedaríamos
    // congelados aquí — el mismo bug de splash que motivó esta pantalla,
    // solo que un paso más adelante. Si en 2.5s seguimos en /launch, forzamos
    // una navegación COMPLETA (window.location), que el service worker SÍ
    // sirve desde caché con network-first + fallback.
    const t = setTimeout(() => {
      if (window.location.pathname === '/launch') window.location.replace('/trips')
    }, 2500)
    return () => clearTimeout(t)
  }, [router])

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-[#0F0D0B]"
      style={{ paddingTop: 'var(--tabi-safe-top)', paddingBottom: 'var(--tabi-safe-bottom)' }}
    >
      <TabiLoader size={128} />
      <span className="font-display text-3xl tracking-tight text-[#F2EDE9] lowercase">tabi</span>

      <div className="absolute bottom-12 flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B] animate-pulse" />
        <span className="text-[12px] text-[#A89E94] tracking-wide">Planificando tu viaje…</span>
      </div>
    </div>
  )
}
