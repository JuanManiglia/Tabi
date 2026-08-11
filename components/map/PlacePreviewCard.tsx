'use client'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, Timer, AlertTriangle, Clock, CheckCircle2, Heart, Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { type PlaceCategory } from '@/lib/trips/places'
import { type SelectedPlace } from './MapPanel'

/** Ronda Q (Q2) — datos mínimos de la parada vecina para el "asomo" del
 *  carrusel: solo lo necesario para pintar una tira de 14px (foto o color de
 *  categoría), nunca el objeto Place completo. */
export type PreviewPeek = { photoUrl: string | null; category: PlaceCategory } | null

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
  /** Ya marcada como visitada (localStorage `tabi:visited:*`, resuelto por
   *  MapPanel). Ronda N (V2b): accionable cuando `canEdit`, solo lectura si no. */
  visited?: boolean
  onToggleVisited?: () => void
  /** Ronda N (V2b) — ya en la lista de deseos o ya es una parada guardada del
   *  itinerario (place.saved): oculta "Guardar" en ambos casos. */
  wished?: boolean
  onSave?: () => void
  /** Guardando en deseos (deshabilita "Guardar" mientras dura). */
  saving?: boolean
  /** Ronda I — false para un colaborador 'viewer': sin Visitado accionable ni Guardar. */
  canEdit?: boolean
  /** Ronda P (P3) — true si el día de esta parada tiene más de una parada
   *  (hay algo por lo que navegar). Sin esto, ni las flechas ni el swipe
   *  horizontal hacen nada — mismo criterio que hasNav de la ficha rica. */
  hasNav?: boolean
  /** undefined en el primer/último lugar del día — sin wrap. */
  onPrev?: () => void
  onNext?: () => void
  /** Ronda Q (Q2) — parada anterior/siguiente del día activo, solo para
   *  pintar el "asomo" del carrusel (refuerza que hay más a los lados,
   *  reforzando el swipe de P3). null cuando no hay vecina en ese lado. */
  prevPeek?: PreviewPeek
  nextPeek?: PreviewPeek
  onOpenFicha: () => void
  onDismiss: () => void
}

/** Ronda Q (Q2) — tira de 14px que asoma a un lado de la tarjeta cuando hay
 *  parada vecina: foto recortada si existe, si no un bloque del color de su
 *  categoría. Atenuada (opacity) para que se lea como "detrás", no como otra
 *  tarjeta completa. Tocarla navega, igual que la flecha de ese lado. */
function PeekSliver({ peek, side, onTap }: { peek: PreviewPeek; side: 'left' | 'right'; onTap?: () => void }) {
  if (!peek) return <div className="w-3.5 flex-shrink-0" aria-hidden />
  const cfg = CATEGORY_CONFIG[peek.category]
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={side === 'left' ? 'Parada anterior' : 'Siguiente parada'}
      tabIndex={-1}
      className={cn(
        'w-3.5 flex-shrink-0 overflow-hidden opacity-50 hover:opacity-70 transition-opacity',
        side === 'left' ? 'rounded-l-2xl' : 'rounded-r-2xl',
      )}
    >
      {peek.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={peek.photoUrl} alt="" className={cn('w-full h-full object-cover', side === 'left' ? 'object-right' : 'object-left')} />
      ) : (
        <div className={cn('w-full h-full', cfg.bg)} />
      )}
    </button>
  )
}

export function PlacePreviewCard({ place, dwellMin, closed, permanentlyClosed, visited, onToggleVisited, wished, onSave, saving, canEdit = true, hasNav, onPrev, onNext, prevPeek = null, nextPeek = null, onOpenFicha, onDismiss }: Props) {
  const cfg = place ? CATEGORY_CONFIG[place.category] : null
  const Icon = cfg?.icon
  // "Guardar" solo tiene sentido para un lugar que TODAVÍA no es parte del
  // viaje/deseos — hoy previewPlace siempre es una parada ya guardada
  // (openPlacePreview solo se abre desde marcadores del itinerario), así que
  // en la práctica esta condición nunca se cumple; queda lista para cuando la
  // previa también se abra desde un POI/wishlist sin guardar.
  const showSave = !!place && !place.saved && !wished
  return (
    <AnimatePresence>
      {place && (
        <div className="md:hidden absolute inset-x-3 bottom-[244px] z-30 flex items-stretch gap-1">
        <PeekSliver peek={hasNav ? prevPeek : null} side="left" onTap={onPrev} />
        <motion.div
          key={place.savedPlaceId ?? place.googlePlaceId}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={0.15}
          onDragEnd={(_, info) => {
            // Ronda P (P3) — swipe horizontal = parada anterior/siguiente;
            // gana cuando el movimiento es más horizontal que vertical (evita
            // que un swipe diagonal dispare las dos cosas a la vez). drag="y"
            // no impide que `info.offset`/`velocity` reporten el eje X real —
            // solo limita el desplazamiento VISUAL de la tarjeta a Y.
            const absX = Math.abs(info.offset.x)
            const absY = Math.abs(info.offset.y)
            if (hasNav && absX > 50 && absX > absY) {
              if (info.offset.x < 0) onNext?.()
              else onPrev?.()
              return
            }
            if (info.offset.y > 40 || info.velocity.y > 300) onDismiss()
          }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          className="flex-1 min-w-0 bg-surface rounded-2xl shadow-modal border border-ink/[0.08] p-3 touch-none"
        >
          {/* Flechas de parada anterior/siguiente (Ronda P, P3) — centradas en
              la altura de la fila foto+contenido (58px), no en toda la
              tarjeta (la descripción de abajo hace su alto variable). Mismo
              patrón visual/semántico que la navegación de la ficha rica
              (disabled+atenuado en los extremos, sin wrap). */}
          <div className="relative flex items-start gap-3">
            {hasNav && (
              <>
                <button
                  type="button"
                  onClick={onPrev}
                  disabled={!onPrev}
                  aria-label="Parada anterior"
                  className="absolute -left-4 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-surface shadow-card border border-ink/[0.08] flex items-center justify-center text-ink-muted disabled:opacity-30 active:bg-ink/[0.05] transition-colors"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  disabled={!onNext}
                  aria-label="Siguiente parada"
                  className="absolute -right-4 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-surface shadow-card border border-ink/[0.08] flex items-center justify-center text-ink-muted disabled:opacity-30 active:bg-ink/[0.05] transition-colors"
                >
                  <ChevronRight size={15} />
                </button>
              </>
            )}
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
              <p className="font-display text-[17px] font-bold text-ink leading-tight truncate">{place.name}</p>
              {place.rating != null && (
                <span className="inline-flex items-center gap-1 text-[13px] text-amber-500 font-medium mt-0.5">
                  <Star size={11} fill="currentColor" />
                  {place.rating.toFixed(1)}
                  {place.ratingCount != null && (
                    <span className="text-ink-faint font-normal">({place.ratingCount.toLocaleString('es-ES')})</span>
                  )}
                </span>
              )}
              <p className="flex items-center gap-1 text-[13.5px] leading-[1.5] text-ink-muted mt-1">
                <Timer size={12} className="flex-shrink-0" />
                Estancia ~{fmtDur(dwellMin)}
              </p>
              {/* Horario de HOY — mismo dato que la ficha rica (fetchPlaceEnrichment
                  → todayHours), aquí con prefijo "Hoy" para que se entienda sin
                  abrir la ficha completa. */}
              {place.todayHours && (
                <p className="flex items-center gap-1 text-[13.5px] leading-[1.5] text-ink-muted mt-0.5">
                  <Clock size={12} className="flex-shrink-0" />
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
            </div>
          </div>

          {/* Descripción (Ronda N, V2b) — "Acerca de" 2 líneas, mismo
              enriquecimiento que la ficha rica (editorialSummary de Google) o,
              si Google no tiene, la nota de la parada. */}
          {place.description && (
            <p className="text-[13.5px] text-ink-muted leading-[1.5] line-clamp-2 mt-2">
              {place.description}
            </p>
          )}

          {/* Fila de acciones (Ronda N, V2b) — Visitado accionable + Guardar
              (condicional) + Ficha, mismo criterio canEdit que las tarjetas
              del sheet (V2a): el lector ve el estado de Visitado pero no lo
              togglea, y no ve Guardar (mismo gateo que el corazón de la ficha
              rica en MapPanel). */}
          <div className="flex items-center gap-1.5 mt-2.5 pt-2.5 border-t border-ink/[0.06]">
            {canEdit && onToggleVisited ? (
              <button
                type="button"
                onClick={onToggleVisited}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors',
                  visited ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
                )}
              >
                <CheckCircle2 size={12} strokeWidth={2.5} />
                {visited ? 'Visitado' : 'Marcar visitado'}
              </button>
            ) : visited ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <CheckCircle2 size={12} strokeWidth={2.5} /> Visitado
              </span>
            ) : null}
            {canEdit && showSave && onSave && (
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-surface-subtle text-ink-muted hover:text-brand-400 transition-colors disabled:opacity-60"
              >
                {saving ? <Loader2 size={12} className="animate-spin" /> : <Heart size={12} />}
                Guardar
              </button>
            )}
            <button
              type="button"
              onClick={onOpenFicha}
              className="ml-auto flex-shrink-0 px-3 py-1.5 rounded-xl bg-brand-400 text-white text-[13px] font-semibold hover:bg-brand-500 transition-colors"
            >
              Ficha
            </button>
          </div>
        </motion.div>
        <PeekSliver peek={hasNav ? nextPeek : null} side="right" onTap={onNext} />
        </div>
      )}
    </AnimatePresence>
  )
}
