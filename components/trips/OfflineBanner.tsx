'use client'
import { WifiOff } from 'lucide-react'

// Ronda R (R1b) — chip ámbar (mockup aprobado): visible en cuanto
// useOnlineStatus dice que no hay red, sea cual sea el origen de los datos
// que se estén mostrando (props frescas de una visita previa cacheada por el
// service worker, o la snapshot de IndexedDB) — si estás offline AHORA
// MISMO, lo que ves es necesariamente "tu plan guardado", no algo en vivo.
export function OfflineBanner() {
  return (
    <div className="sticky top-0 z-40 flex items-center justify-center gap-1.5 bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[12.5px] font-semibold px-4 py-2 border-b border-amber-200 dark:border-amber-500/20">
      <WifiOff size={13} className="flex-shrink-0" />
      Sin conexión — mostrando tu plan guardado
    </div>
  )
}
