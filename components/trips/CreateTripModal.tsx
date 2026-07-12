'use client'
import { useState, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { X, Plus, ChevronRight, ChevronLeft, MapPin, Calendar, Image as ImageIcon, Check, Sparkles } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { format, differenceInDays } from 'date-fns'
import { es } from 'date-fns/locale'
import { cn } from '@/lib/utils'
import { searchUnsplashCovers, type UnsplashPhoto } from '@/app/actions/unsplash'
import { createTripAction } from '@/app/actions/trips'
import { buildItineraryWithAI } from '@/app/actions/assistant'
import { track } from '@/lib/analytics'
import { type ItineraryPace } from '@/app/actions/ai'

interface Props {
  open: boolean
  onClose: () => void
}

const STEPS = [
  { id: 'destinations', label: 'Destinos',  icon: MapPin },
  { id: 'dates',        label: 'Fechas',    icon: Calendar },
  { id: 'assistant',    label: 'Asistente', icon: Sparkles },
  { id: 'cover',        label: 'Portada',   icon: ImageIcon},
] as const

const INTERESTS = ['Comida', 'Cultura', 'Naturaleza', 'Arte', 'Historia', 'Compras', 'Vida nocturna', 'Aventura', 'Relax', 'Fotografía']
const PACES: { id: ItineraryPace; label: string; sub: string }[] = [
  { id: 'relax',       label: 'Relax',       sub: '2-3/día' },
  { id: 'equilibrado', label: 'Equilibrado', sub: '3-4/día' },
  { id: 'intenso',     label: 'Intenso',     sub: '4-5/día' },
]

type StepId = typeof STEPS[number]['id']

interface DateRange {
  from: Date | undefined
  to: Date | undefined
}

export default function CreateTripModal({ open, onClose }: Props) {
  const router = useRouter()
  const [step, setStep] = useState<StepId>('destinations')
  const [direction, setDirection] = useState<1 | -1>(1)

  // Step 1: Destinations
  const [destinationInput, setDestinationInput] = useState('')
  const [destinations, setDestinations] = useState<string[]>([])

  // Step 2: Dates
  const [range, setRange] = useState<DateRange>({ from: undefined, to: undefined })

  // Step 3: Cover
  const [photos, setPhotos] = useState<UnsplashPhoto[]>([])
  const [photosLoading, setPhotosLoading] = useState(false)
  const [selectedPhoto, setSelectedPhoto] = useState<UnsplashPhoto | null>(null)

  // Step 3: AI assistant
  const [aiEnabled, setAiEnabled]   = useState(true)
  const [pace, setPace]             = useState<ItineraryPace>('equilibrado')
  const [interests, setInterests]   = useState<string[]>([])
  const [withKids, setWithKids]     = useState(false)
  const toggleInterest = (i: string) =>
    setInterests(prev => (prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i]))

  // Submission
  const [submitting, setSubmitting]   = useState(false)
  const [buildingMsg, setBuildingMsg] = useState<string | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const tripTitle = destinations.length > 0
    ? destinations.slice(0, 2).join(' · ') + (destinations.length > 2 ? ` +${destinations.length - 2}` : '')
    : ''

  const addDestination = () => {
    const val = destinationInput.trim()
    if (val && !destinations.includes(val)) {
      setDestinations(prev => [...prev, val])
    }
    setDestinationInput('')
  }

  const removeDestination = (d: string) => setDestinations(prev => prev.filter(x => x !== d))

  const goTo = (target: StepId, dir: 1 | -1) => {
    setDirection(dir)
    setStep(target)
  }

  const goNext = async () => {
    if (step === 'destinations') {
      if (destinationInput.trim()) addDestination()
      goTo('dates', 1)
    } else if (step === 'dates') {
      goTo('assistant', 1)
    } else if (step === 'assistant') {
      // Fetch Unsplash when entering the cover step
      goTo('cover', 1)
      if (destinations.length > 0 && photos.length === 0) {
        setPhotosLoading(true)
        const results = await searchUnsplashCovers(destinations[0])
        setPhotos(results)
        setPhotosLoading(false)
      }
    } else {
      await handleSubmit()
    }
  }

  const goPrev = () => {
    if (step === 'dates') goTo('destinations', -1)
    else if (step === 'assistant') goTo('dates', -1)
    else if (step === 'cover') goTo('assistant', -1)
  }

  const handleSubmit = async () => {
    if (submitting) return
    setSubmitting(true)
    setBuildingMsg('Creando tu viaje…')
    try {
      const { id } = await createTripAction({
        title:             tripTitle || 'Mi viaje',
        destinations,
        startDate:         range.from ? format(range.from, 'yyyy-MM-dd') : null,
        endDate:           range.to   ? format(range.to,   'yyyy-MM-dd') : null,
        coverUrl:          selectedPhoto?.url ?? null,
        coverAttribution:  selectedPhoto ? `${selectedPhoto.attribution.name} on Unsplash` : null,
      })
      track('trip_created', { with_ai: aiEnabled, days: duration, destinations: destinations.length })

      if (aiEnabled && destinations.length > 0) {
        setBuildingMsg('Armando tu itinerario con IA…')
        try {
          const { added, located } = await buildItineraryWithAI({
            tripId:      id,
            destination: destinations.join(', '),
            pace, interests, withKids,
          })
          track('ai_itinerary_built', { added, located })
          if (added > 0 && located === 0) {
            // Geocoding down — places exist but have no pins. Surface it instead
            // of failing silently; the trip view self-heals on next open.
            toast.warning(`Viaje creado con ${added} lugares, pero no se pudieron ubicar en el mapa. Se reintentará automáticamente al abrir el viaje.`)
          } else {
            toast.success(added > 0 ? `¡Viaje creado con ${added} lugares! ✈️` : '¡Viaje creado! ✈️')
          }
        } catch {
          toast.success('¡Viaje creado! ✈️')
        }
      } else {
        toast.success('¡Viaje creado! ✈️')
      }

      handleClose()
      router.push(`/trips/${id}`)
    } catch {
      toast.error('No se pudo crear el viaje. Inténtalo de nuevo.')
      setSubmitting(false)
      setBuildingMsg(null)
    }
  }

  const handleClose = useCallback(() => {
    onClose()
    // Reset after animation
    setTimeout(() => {
      setStep('destinations')
      setDestinations([])
      setDestinationInput('')
      setRange({ from: undefined, to: undefined })
      setSelectedPhoto(null)
      setPhotos([])
      setSubmitting(false)
      setBuildingMsg(null)
      setAiEnabled(true)
      setPace('equilibrado')
      setInterests([])
      setWithKids(false)
    }, 300)
  }, [onClose])

  const stepIndex = STEPS.findIndex(s => s.id === step)
  const canProceed = step === 'destinations'
    ? destinations.length > 0 || destinationInput.trim().length > 0
    : true

  const duration = range.from && range.to ? differenceInDays(range.to, range.from) + 1 : null

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-sm"
            onClick={handleClose}
          />

          {/* Modal — centered by the flex wrapper, never by translate classes:
              Framer Motion owns `transform` on the element it animates and leaves
              it as `none` when the animation settles, wiping Tailwind translates
              (the card drifted off-center and its flex-1 body collapsed to 0). */}
          <motion.div
            key="modal"
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ duration: 0.25, ease: [0.34, 1.56, 0.64, 1] }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div className="w-full md:w-[520px] max-h-full md:max-h-[90vh] bg-surface rounded-3xl shadow-modal overflow-hidden flex flex-col pointer-events-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-ink/[0.06] flex-shrink-0">
              <div>
                <p className="text-xs font-semibold text-ink-faint uppercase tracking-widest">
                  Paso {stepIndex + 1} de {STEPS.length}
                </p>
                <h2 className="font-display text-display-xs text-ink font-semibold mt-0.5">
                  {STEPS[stepIndex].label}
                </h2>
              </div>
              <button
                onClick={handleClose}
                aria-label="Cerrar"
                className="p-2 rounded-xl text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Progress bar */}
            <div className="h-0.5 bg-surface-subtle flex-shrink-0">
              <motion.div
                className="h-full bg-brand-400"
                animate={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
                transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
              />
            </div>

            {/* Step content — flex-auto (NOT flex-1: basis-0 collapses when the
                card is auto-height) so the body sizes to the step and shrinks +
                scrolls only when the card hits max-h. */}
            <div className="flex-auto min-h-0 overflow-hidden relative">
              <AnimatePresence mode="wait" initial={false} custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  variants={{
                    enter: (d: number) => ({ x: d * 40, opacity: 0 }),
                    center: { x: 0, opacity: 1 },
                    exit:  (d: number) => ({ x: d * -40, opacity: 0 }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
                  className="px-6 py-5 overflow-y-auto max-h-full"
                >
                  {step === 'destinations' && (
                    <StepDestinations
                      input={destinationInput}
                      setInput={setDestinationInput}
                      destinations={destinations}
                      onAdd={addDestination}
                      onRemove={removeDestination}
                    />
                  )}
                  {step === 'dates' && (
                    <StepDates range={range} setRange={setRange} duration={duration} />
                  )}
                  {step === 'assistant' && (
                    <StepAssistant
                      enabled={aiEnabled} setEnabled={setAiEnabled}
                      pace={pace} setPace={setPace}
                      interests={interests} toggleInterest={toggleInterest}
                      withKids={withKids} setWithKids={setWithKids}
                    />
                  )}
                  {step === 'cover' && (
                    <StepCover
                      photos={photos}
                      loading={photosLoading}
                      selected={selectedPhoto}
                      onSelect={setSelectedPhoto}
                    />
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Building overlay (creating + AI itinerary) */}
              {submitting && buildingMsg && (
                <div className="absolute inset-0 bg-surface/95 backdrop-blur-sm flex flex-col items-center justify-center gap-4 px-6 text-center z-10">
                  <div className="w-12 h-12 rounded-full border-[3px] border-brand-400/25 border-t-brand-400 animate-spin" />
                  <div>
                    <p className="font-display text-base font-semibold text-ink">{buildingMsg}</p>
                    {aiEnabled && (
                      <p className="text-xs text-ink-faint mt-1">La IA está eligiendo lugares… puede tardar unos segundos.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-ink/[0.06] flex-shrink-0">
              <button
                onClick={goPrev}
                disabled={stepIndex === 0}
                className="flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink disabled:opacity-0 disabled:pointer-events-none transition-colors"
              >
                <ChevronLeft size={16} />
                Atrás
              </button>

              <button
                onClick={goNext}
                disabled={!canProceed || submitting}
                className={cn(
                  'flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-[background-color,box-shadow,opacity,transform] duration-150',
                  canProceed && !submitting
                    ? 'bg-brand-400 text-white shadow-floating hover:bg-brand-500'
                    : 'bg-surface-subtle text-ink-faint cursor-not-allowed'
                )}
              >
                {submitting ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : step === 'cover' ? (
                  <>Crear viaje <Check size={15} /></>
                ) : (
                  <>Siguiente <ChevronRight size={15} /></>
                )}
              </button>
            </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

// ─── Step 1: Destinations ────────────────────────────────────────────────────

function StepDestinations({
  input, setInput, destinations, onAdd, onRemove,
}: {
  input: string
  setInput: (v: string) => void
  destinations: string[]
  onAdd: () => void
  onRemove: (d: string) => void
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">¿A dónde vas? Añade uno o varios destinos.</p>
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onAdd() } }}
          placeholder="Ciudad o país…"
          autoFocus
          className="flex-1 px-4 py-3 bg-surface-subtle border border-ink/[0.08] rounded-xl text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-400/30 focus:border-brand-400 transition-colors"
        />
        <button
          onClick={onAdd}
          disabled={!input.trim()}
          className="px-3 py-3 bg-brand-400 text-white rounded-xl disabled:opacity-40 hover:bg-brand-500 transition-colors"
          aria-label="Añadir destino"
        >
          <Plus size={18} />
        </button>
      </div>
      {destinations.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {destinations.map(d => (
            <span
              key={d}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-50 text-brand-600 text-sm font-medium rounded-full"
            >
              <MapPin size={12} />
              {d}
              <button
                onClick={() => onRemove(d)}
                className="ml-0.5 text-brand-400 hover:text-brand-600 transition-colors"
                aria-label={`Eliminar ${d}`}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Step 2: Dates ───────────────────────────────────────────────────────────

function StepDates({ range, setRange, duration }: { range: DateRange; setRange: (r: DateRange) => void; duration: number | null }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">Selecciona el rango de fechas de tu viaje.</p>
      {duration !== null && (
        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-brand-50 rounded-full">
          <Calendar size={13} className="text-brand-400" />
          <span className="text-sm font-medium text-brand-600">{duration} {duration === 1 ? 'día' : 'días'}</span>
        </div>
      )}
      <div className="flex justify-center">
        <DayPicker
          mode="range"
          selected={{ from: range.from, to: range.to }}
          onSelect={sel => setRange({ from: sel?.from, to: sel?.to })}
          locale={es}
          startMonth={new Date()}
          modifiersStyles={{
            selected: { backgroundColor: '#FF6B6B', color: 'white', borderRadius: '8px' },
            range_middle: { backgroundColor: '#FFE8E8', color: '#E71111', borderRadius: 0 },
            today: { fontWeight: 700 },
          }}
          styles={{
            day: { borderRadius: '8px' },
            caption_label: { fontWeight: 600, fontSize: '0.875rem' },
          }}
        />
      </div>
    </div>
  )
}

// ─── Step 3: AI assistant ────────────────────────────────────────────────────

function StepAssistant({
  enabled, setEnabled, pace, setPace, interests, toggleInterest, withKids, setWithKids,
}: {
  enabled: boolean
  setEnabled: (v: boolean) => void
  pace: ItineraryPace
  setPace: (p: ItineraryPace) => void
  interests: string[]
  toggleInterest: (i: string) => void
  withKids: boolean
  setWithKids: (v: boolean) => void
}) {
  return (
    <div className="space-y-5">
      {/* Enable toggle */}
      <button
        onClick={() => setEnabled(!enabled)}
        className={cn(
          'w-full flex items-center gap-3 p-3.5 rounded-2xl border-2 text-left transition-colors',
          enabled ? 'border-brand-400/40 bg-brand-50/50' : 'border-ink/[0.08] bg-surface-subtle',
        )}
      >
        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0', enabled ? 'bg-brand-400 text-white' : 'bg-surface text-ink-faint')}>
          <Sparkles size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-ink">Arma mi itinerario con IA</p>
          <p className="text-[11.5px] text-ink-muted leading-snug">Sugiere lugares día a día, listos para editar. <span className="text-brand-500 font-semibold">Pro</span></p>
        </div>
        <Toggle on={enabled} />
      </button>

      {enabled ? (
        <div className="space-y-4">
          {/* Pace */}
          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">Ritmo del viaje</p>
            <div className="grid grid-cols-3 gap-2">
              {PACES.map(p => (
                <button
                  key={p.id}
                  onClick={() => setPace(p.id)}
                  className={cn(
                    'py-2.5 rounded-xl text-center transition-colors border',
                    pace === p.id ? 'bg-brand-50 border-brand-400/40 text-brand-600' : 'bg-surface-subtle border-ink/[0.06] text-ink-muted hover:text-ink',
                  )}
                >
                  <p className="text-[13px] font-semibold">{p.label}</p>
                  <p className="text-[10px] text-ink-faint mt-0.5">{p.sub}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Interests */}
          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">¿Qué te interesa? <span className="font-normal text-ink-faint">(opcional)</span></p>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map(i => {
                const on = interests.includes(i)
                return (
                  <button
                    key={i}
                    onClick={() => toggleInterest(i)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors border',
                      on ? 'bg-brand-400 text-white border-brand-400' : 'bg-surface-subtle text-ink-muted border-ink/[0.06] hover:text-ink',
                    )}
                  >
                    {i}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Kids */}
          <button
            onClick={() => setWithKids(!withKids)}
            className="w-full flex items-center justify-between p-3 rounded-xl bg-surface-subtle border border-ink/[0.06]"
          >
            <span className="text-[13px] font-medium text-ink">Viajo con niños</span>
            <Toggle on={withKids} />
          </button>
        </div>
      ) : (
        <p className="text-xs text-ink-faint text-center px-4 text-balance">
          Crearás un viaje vacío y añadirás los lugares tú mismo. Puedes pedir el itinerario a la IA más adelante.
        </p>
      )}
    </div>
  )
}

function Toggle({ on }: { on: boolean }) {
  return (
    <div className={cn('w-10 h-6 rounded-full flex-shrink-0 relative transition-colors', on ? 'bg-brand-400' : 'bg-ink/15')}>
      <div className={cn('absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
    </div>
  )
}

// ─── Step 4: Cover ───────────────────────────────────────────────────────────

function StepCover({ photos, loading, selected, onSelect }: {
  photos: UnsplashPhoto[]
  loading: boolean
  selected: UnsplashPhoto | null
  onSelect: (p: UnsplashPhoto | null) => void
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-2" style={{ minHeight: 200 }}>
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="skeleton rounded-xl aspect-video" />
        ))}
      </div>
    )
  }

  if (photos.length === 0) {
    return (
      <div className="text-center py-8 text-ink-muted">
        <ImageIcon size={32} className="mx-auto mb-3 opacity-30" />
        <p className="text-sm">No se encontraron fotos para este destino.</p>
        <p className="text-xs mt-1">Puedes añadir una portada más tarde.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">Elige una foto de portada para tu viaje.</p>
      <div className="grid grid-cols-3 gap-2 max-h-64 overflow-y-auto">
        {photos.map(photo => (
          <button
            key={photo.id}
            onClick={() => onSelect(selected?.id === photo.id ? null : photo)}
            className="relative rounded-xl overflow-hidden aspect-video focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
          >
            <img src={photo.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
            <AnimatePresence>
              {selected?.id === photo.id && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-brand-400/60 flex items-center justify-center"
                >
                  <div className="w-7 h-7 rounded-full bg-white flex items-center justify-center">
                    <Check size={14} className="text-brand-400" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </button>
        ))}
      </div>
      {selected && (
        <p className="text-xs text-ink-faint">
          Foto de{' '}
          <a
            href={`https://unsplash.com/@${selected.attribution.username}`}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
          >
            {selected.attribution.name}
          </a>
          {' '}en Unsplash
        </p>
      )}
    </div>
  )
}
