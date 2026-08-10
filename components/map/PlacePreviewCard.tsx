'use client'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, Timer, AlertTriangle, Clock, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { type SelectedPlace } from './MapPanel'

// Vista previa de un toque (Ronda M, Feature F) — móvil: primer toque en un
// marcador de parada guardada abre ESTO en vez de la ficha rica; "Ficha" (o
// un segundo toque en el mismo marcador, ver handlePlaceClick en MapPanel)
// abre la ficha completa. Componente puramente presentacional: MapPanel
// resuelve el cronograma/cierres y pasa datos ya calculados — nada de estado
// propio ni efectos, así que es seguro renderizarlo fuera del árbol del mapa
// (verificación visual en debug) sin arrastrar Google Maps.

/** Mismo estilo que fmtDur en DayColumn/SegmentConnector/MobileMapDaySheet/MapPanel. */
const fmtDur = (min: number) =>
  min >= 60 ? `${Math.floor(min / 60)}h${min % 60 > 0 ? ` ${min % 60}min` : ''}` : `${min} min`

interface Props {
  place: SelectedPlace | null
  /** Estancia efectiva ya resuelta (effectiveDwellMin) — MapPanel decide con
   *  qué duration_min calcularla (la viva de `places`, no la copia congelada
   *  en `place`), este componente solo la formatea. */
  dwellMin: number
  /** Suele cerrar el día planificado (closedPlaceIds en MapPanel). */
  closed?: boolean
  /** Cerrado permanentemente (permanentlyClosedIds en MapPanel) — prioridad
   *  sobre `closed` si ambos aplicaran. */
  permanentlyClosed?: boolean
  /** Ronda N (N2) — ya marcada como visitada (localStorage `tabi:visited:*`,
   *  resuelto por MapPanel). Solo lectura aquí: marcar/desmarcar sigue en la
   *  ficha rica y en la tarjeta del itinerario. */
  visited?: boolean
  onOpenFicha: () => void
  onDismiss: () => void
}

export function PlacePreviewCard({ place, dwellMin, closed, permanentlyClosed, visited, onOpenFicha, onDismiss }: Props) {
  const cfg = place ? CATEGORY_CONFIG[place.category] : null
  const Icon = cfg?.icon
  return (
    <AnimatePresence>
      {place && (
        <motion.div
          key={place.savedPlaceId ?? place.googlePlaceId}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={0.15}
          onDragEnd={(_, info) => {
            if (info.offset.y > 40 || info.velocity.y > 300) onDismiss()
          }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          className="md:hidden absolute inset-x-3 bottom-[244px] z-30 bg-surface rounded-2xl shadow-modal border border-ink/[0.08] p-3 flex items-start gap-3 touch-none"
        >
          {/* Foto */}
          <div className="flex-shrink-0 w-[58px] h-[58px] rounded-xl overflow-hidden bg-surface-subtle">
            {place.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={place.photoUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className={cn('w-full h-full flex items-center justify-center', cfg?.bg)}>
                {Icon && <Icon size={20} className={cfg?.text} />}
              </div>
            )}
          </div>

          {/* Contenido */}
          <div className="flex-1 min-w-0">
            <p className="font-display text-[15px] font-bold text-ink leading-tight truncate">{place.name}</p>
            {place.rating != null && (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-amber-500 font-medium mt-0.5">
                <Star size={10} fill="currentColor" />
                {place.rating.toFixed(1)}
                {place.ratingCount != null && (
                  <span className="text-ink-faint font-normal">({place.ratingCount.toLocaleString('es-ES')})</span>
                )}
              </span>
            )}
            <p className="flex items-center gap-1 text-[11.5px] text-ink-muted mt-1">
              <Timer size={11} className="flex-shrink-0" />
              Estancia ~{fmtDur(dwellMin)}
            </p>
            {/* Horario de HOY (Ronda N, N2) — mismo dato que la ficha rica
                (fetchPlaceEnrichment → todayHours), aquí con prefijo "Hoy" para
                que se entienda sin abrir la ficha completa. */}
            {place.todayHours && (
              <p className="flex items-center gap-1 text-[11px] text-ink-muted mt-0.5">
                <Clock size={11} className="flex-shrink-0" />
                <span className="truncate">Hoy {place.todayHours}</span>
              </p>
            )}
            {permanentlyClosed ? (
              <span className="inline-flex w-fit items-center gap-1 mt-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400">
                <AlertTriangle size={10} strokeWidth={2.5} /> Cerrado permanentemente
              </span>
            ) : closed ? (
              <span className="inline-flex w-fit items-center gap-1 mt-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <AlertTriangle size={10} strokeWidth={2.5} /> Suele cerrar este día
              </span>
            ) : null}
            {/* "Visitado" de solo lectura (Ronda N, N2) — marcar/desmarcar sigue
                viviendo en la ficha rica y en la tarjeta del itinerario. */}
            {visited && (
              <span className="inline-flex w-fit items-center gap-1 mt-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <CheckCircle2 size={10} strokeWidth={2.5} /> Visitado
              </span>
            )}
          </div>

          {/* Ficha */}
          <button
            type="button"
            onClick={onOpenFicha}
            className="flex-shrink-0 self-center px-3 py-2 rounded-xl bg-brand-400 text-white text-[12.5px] font-semibold hover:bg-brand-500 transition-colors"
          >
            Ficha
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
