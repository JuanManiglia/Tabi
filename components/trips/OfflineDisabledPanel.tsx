'use client'
import { CloudOff } from 'lucide-react'

// Ronda R (R1b) — gris elegante para lo que necesita red de verdad (mapa,
// rutas, IA, búsqueda) cuando estamos offline: nada de spinners eternos ni
// errores rojos, un estado quieto y honesto que explica qué pasa y cuándo
// vuelve, sin fingir que el widget está "cargando".
export function OfflineDisabledPanel({ label, className = '' }: { label: string; className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 py-14 px-6 text-center bg-surface-subtle rounded-2xl border border-ink/[0.06] ${className}`}>
      <CloudOff size={22} className="text-ink-faint" />
      <p className="text-sm font-medium text-ink-muted">{label}</p>
      <p className="text-xs text-ink-faint">Vuelve al recuperar conexión</p>
    </div>
  )
}
