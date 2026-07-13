'use client'
import { useState } from 'react'
import { BedDouble, Plane, X, ChevronRight } from 'lucide-react'
import { type DaySuggestion } from '@/lib/trips/suggestions'
import { track } from '@/lib/analytics'

// Banners de asistente estilo Wanderlog para UN día concreto: falta de
// alojamiento y tramos largos sin transporte. Se muestran bajo la cabecera del
// día. Cada uno se puede descartar en la sesión.
export function DaySuggestions({ suggestions, onNavigate }: {
  suggestions: DaySuggestion[]
  onNavigate: (section: 'stays' | 'flights') => void
}) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())

  const rows = suggestions
    .map((s, i) => {
      const key = s.kind === 'lodging' ? `stay:${s.range}` : `leg:${s.fromTitle}:${s.toTitle}:${i}`
      return { key, s }
    })
    .filter(r => !dismissed.has(r.key))

  if (rows.length === 0) return null

  return (
    <div className="space-y-2 mb-3">
      {rows.map(({ key, s }) => {
        const stay = s.kind === 'lodging'
        const Icon = stay ? BedDouble : Plane
        const text = stay
          ? `Parece que aún no tienes alojamiento${s.city ? ` en ${s.city}` : ''} para ${s.range} (${s.nights} ${s.nights === 1 ? 'noche' : 'noches'}).`
          : `Trayecto largo: ${s.fromTitle} → ${s.toTitle} · ${s.km} km. ¿Añadir un vuelo o tren?`
        const accent = stay ? '#9B59D4' : '#4B9EF5'
        return (
          <div
            key={key}
            className="flex items-center gap-2.5 rounded-xl border px-3 py-2"
            style={{
              background: `color-mix(in srgb, ${accent} 10%, transparent)`,
              borderColor: `color-mix(in srgb, ${accent} 22%, transparent)`,
            }}
          >
            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-white" style={{ background: accent }}>
              <Icon size={14} />
            </div>
            <p className="flex-1 min-w-0 text-[12px] text-ink leading-snug">{text}</p>
            <button
              onClick={() => {
                track('suggestion_click', { kind: s.kind })
                onNavigate(stay ? 'stays' : 'flights')
              }}
              className="flex items-center gap-0.5 flex-shrink-0 text-[11.5px] font-semibold text-white rounded-full px-2.5 py-1 transition-opacity hover:opacity-90"
              style={{ background: accent }}
            >
              {stay ? 'Añadir hotel' : 'Añadir transporte'}<ChevronRight size={12} />
            </button>
            <button
              onClick={() => setDismissed(prev => new Set(prev).add(key))}
              aria-label="Descartar"
              className="flex-shrink-0 p-1 rounded-lg text-ink-faint hover:text-ink transition-colors"
            >
              <X size={13} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
