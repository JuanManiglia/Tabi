'use client'
import { useState, useTransition, useRef, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, X, Plus, Search, Check, Trash2, AlertTriangle, Sparkles, Camera } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type UnsplashPhoto, searchUnsplashCovers } from '@/app/actions/unsplash'
import {
  updateTripDetails,
  updateTripCover,
  setTripDestinations,
  deleteTripAction,
} from '@/app/actions/trips'
import { estimateDurationsAI } from '@/app/actions/places'
import { fmtHM, parseHM } from '@/lib/trips/schedule'
import { TabiLoader } from '@/components/brand/TabiLoader'
import { CloneExportSection } from './CloneExportSection'
import { ShareSection } from './ShareSection'
import { toggleTripPublic } from '@/app/actions/trips'
import { setTripOptInExplore } from '@/app/actions/templates'

const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY', 'MXN', 'CHF', 'CAD', 'AUD'] as const

const inputCls = 'w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint transition-colors'
const labelCls = 'block text-xs font-medium text-ink-muted mb-1.5'
const sectionCls = 'bg-surface rounded-2xl border border-ink/[0.07] shadow-card p-6 space-y-5'

interface Props { trip: TripWithStatus }

export function TripSettingsView({ trip }: Props) {
  return (
    <div className="min-h-screen bg-surface-muted">
      {/* Compact header strip — safe-top so the device status bar (clock/notch)
          doesn't cover the back arrow + title on native */}
      <div className="bg-surface border-b border-ink/[0.06] safe-top sticky top-0 z-20">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link
            href={`/trips/${trip.id}`}
            className="flex items-center justify-center w-8 h-8 rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
          >
            <ArrowLeft size={18} />
          </Link>
          {trip.cover_url && (
            <div className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0">
              <img src={trip.cover_url} alt="" className="w-full h-full object-cover" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs text-ink-faint">Ajustes del viaje</p>
            <p className="text-sm font-semibold text-ink truncate">{trip.title}</p>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 md:py-8 space-y-5">
        <InfoSection trip={trip} />
        <DurationsAISection trip={trip} />
        <CoverSection trip={trip} />
        <DestinationsSection trip={trip} />
        <ShareSettingsSection trip={trip} />
        <ExploreOptInSection trip={trip} />
        <AdvancedSection trip={trip} />
        <DangerSection trip={trip} />
      </div>
    </div>
  )
}

// ─── Info ─────────────────────────────────────────────────────────────────────

function InfoSection({ trip }: Props) {
  const [title,    setTitle]    = useState(trip.title)
  const [start,    setStart]    = useState(trip.start_date ?? '')
  const [end,      setEnd]      = useState(trip.end_date   ?? '')
  const [currency, setCurrency] = useState(trip.currency   ?? 'EUR')
  const [budget,   setBudget]   = useState(trip.budget?.toString() ?? '')
  const [dayStart, setDayStart] = useState(fmtHM(trip.day_start_min))
  const [dayEnd,   setDayEnd]   = useState(fmtHM(trip.day_end_min))
  const [pending, startT] = useTransition()

  const dirty =
    title !== trip.title ||
    start !== (trip.start_date ?? '') ||
    end   !== (trip.end_date   ?? '') ||
    currency !== (trip.currency ?? 'EUR') ||
    budget !== (trip.budget?.toString() ?? '') ||
    dayStart !== fmtHM(trip.day_start_min) ||
    dayEnd !== fmtHM(trip.day_end_min)

  const save = () => {
    if (!title.trim()) { toast.error('El título no puede estar vacío'); return }
    startT(async () => {
      try {
        await updateTripDetails(trip.id, {
          title:     title.trim(),
          startDate: start || null,
          endDate:   end   || null,
          currency,
          budget:    budget ? parseFloat(budget) : null,
          dayStartMin: parseHM(dayStart) ?? trip.day_start_min,
          dayEndMin: parseHM(dayEnd) ?? trip.day_end_min,
        })
        toast.success('Cambios guardados')
      } catch (e: any) {
        toast.error(e?.message ?? 'Error al guardar')
      }
    })
  }

  return (
    <section className={sectionCls}>
      <h2 className="text-sm font-semibold text-ink">Información</h2>

      <div>
        <label className={labelCls}>Nombre del viaje</label>
        <input value={title} onChange={e => setTitle(e.target.value)} className={inputCls} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Fecha de inicio</label>
          <input type="date" value={start} onChange={e => setStart(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Fecha de fin</label>
          <input type="date" value={end} onChange={e => setEnd(e.target.value)} className={inputCls} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Divisa</label>
          <select value={currency} onChange={e => setCurrency(e.target.value)} className={inputCls}>
            {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Presupuesto</label>
          <input type="number" min="0" placeholder="3000" value={budget} onChange={e => setBudget(e.target.value)} className={inputCls} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Inicio del día</label>
          <input type="time" value={dayStart} onChange={e => setDayStart(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Fin del día</label>
          <input type="time" value={dayEnd} onChange={e => setDayEnd(e.target.value)} className={inputCls} />
        </div>
      </div>
      <p className="text-[11px] text-ink-faint -mt-2">
        Rango por defecto del cronograma y de los avisos de &ldquo;no cabe hoy&rdquo;. Puedes anular cualquiera de los dos para un día concreto desde su cabecera en el itinerario.
      </p>

      <Button variant="primary" size="md" loading={pending} disabled={!dirty} onClick={save}>
        Guardar cambios
      </Button>
    </section>
  )
}

// ─── Ajustar duraciones con IA (todo el viaje) ─────────────────────────────────

function DurationsAISection({ trip }: Props) {
  const [loading, setLoading] = useState(false)

  const run = async () => {
    setLoading(true)
    try {
      const { adjusted } = await estimateDurationsAI(trip.id)
      if (adjusted > 0) toast.success(`${adjusted} ${adjusted === 1 ? 'duración ajustada' : 'duraciones ajustadas'}`)
      else toast('No había paradas sin duración, o no se pudo ajustar ninguna')
    } catch {
      toast.error('No se pudo ajustar duraciones con IA')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className={sectionCls}>
      <h2 className="text-sm font-semibold text-ink">Duraciones con IA</h2>
      <p className="text-[12.5px] text-ink-muted leading-relaxed">
        Rellena la duración estimada de las paradas que aún no la tienen (nunca pisa una duración puesta a mano), en todo el viaje.
      </p>
      <Button variant="secondary" size="md" disabled={loading} onClick={run} leadingIcon={loading ? <TabiLoader size={16} variant="tumble" /> : <Sparkles size={15} />}>
        {loading ? 'Ajustando…' : 'Ajustar duraciones con IA'}
      </Button>
    </section>
  )
}

// ─── Cover ────────────────────────────────────────────────────────────────────

function CoverSection({ trip }: Props) {
  const [query,   setQuery]   = useState('')
  const [photos,  setPhotos]  = useState<UnsplashPhoto[]>([])
  const [loading, setLoading] = useState(false)
  const [current, setCurrent] = useState(trip.cover_url)
  const [pending, startT] = useTransition()
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)

  const search = useCallback((q: string) => {
    if (!q.trim()) { setPhotos([]); return }
    setLoading(true)
    searchUnsplashCovers(q).then(r => { setPhotos(r); setLoading(false) })
  }, [])

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current)
    debounce.current = setTimeout(() => search(query), 500)
    return () => { if (debounce.current) clearTimeout(debounce.current) }
  }, [query, search])

  const pick = (photo: UnsplashPhoto) => {
    startT(async () => {
      try {
        await updateTripCover(trip.id, photo.url, `Photo by ${photo.attribution.name} on Unsplash`)
        setCurrent(photo.url)
        toast.success('Portada actualizada')
      } catch {
        toast.error('Error al actualizar portada')
      }
    })
  }

  return (
    <section className={sectionCls}>
      <h2 className="text-sm font-semibold text-ink">Portada</h2>

      {/* Current cover */}
      {current && (
        <div className="relative rounded-xl overflow-hidden" style={{ aspectRatio: '16/6' }}>
          <img src={current} alt="" className="w-full h-full object-cover" />
          {pending && (
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
              <div className="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            </div>
          )}
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar fotos en Unsplash…"
          className={`${inputCls} pl-8`}
        />
      </div>

      {loading && (
        <div className="flex justify-center py-4">
          <div className="w-5 h-5 rounded-full border-2 border-brand-400/30 border-t-brand-400 animate-spin" />
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map(photo => (
            <button
              key={photo.id}
              onClick={() => pick(photo)}
              disabled={pending}
              className="relative rounded-xl overflow-hidden group"
              style={{ aspectRatio: '4/3' }}
            >
              <img src={photo.thumb} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
              {current === photo.url && (
                <div className="absolute inset-0 bg-brand-400/40 flex items-center justify-center">
                  <Check size={20} className="text-white" />
                </div>
              )}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

// ─── Destinations ─────────────────────────────────────────────────────────────

function DestinationsSection({ trip }: Props) {
  const [dests,   setDests]   = useState(trip.destinations.map(d => d.city))
  const [input,   setInput]   = useState('')
  const [pending, startT] = useTransition()

  const add = () => {
    const val = input.trim()
    if (!val || dests.includes(val)) { setInput(''); return }
    setDests(prev => [...prev, val])
    setInput('')
  }

  const remove = (city: string) => setDests(prev => prev.filter(d => d !== city))

  const dirty = JSON.stringify(dests) !== JSON.stringify(trip.destinations.map(d => d.city))

  const save = () => {
    startT(async () => {
      try {
        await setTripDestinations(trip.id, dests.map(city => ({ city, country: '' })))
        toast.success('Destinos actualizados')
      } catch {
        toast.error('Error al guardar destinos')
      }
    })
  }

  return (
    <section className={sectionCls}>
      <h2 className="text-sm font-semibold text-ink">Destinos</h2>

      {/* Tag list */}
      <div className="flex flex-wrap gap-2">
        {dests.map(city => (
          <span key={city} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-subtle border border-ink/[0.08] rounded-xl text-sm text-ink">
            {city}
            <button onClick={() => remove(city)} className="text-ink-faint hover:text-red-500 transition-colors">
              <X size={12} />
            </button>
          </span>
        ))}
        {dests.length === 0 && (
          <p className="text-sm text-ink-faint">Sin destinos añadidos</p>
        )}
      </div>

      {/* Add input */}
      <div className="flex gap-2">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
          placeholder="Añadir ciudad o país…"
          className={`${inputCls} flex-1`}
        />
        <button
          onClick={add}
          disabled={!input.trim()}
          className="flex items-center justify-center w-10 h-10 bg-brand-400 text-white rounded-xl hover:bg-brand-500 disabled:opacity-40 transition-colors flex-shrink-0"
        >
          <Plus size={16} />
        </button>
      </div>

      <Button variant="primary" size="md" loading={pending} disabled={!dirty} onClick={save}>
        Guardar destinos
      </Button>
    </section>
  )
}

// ─── Share ────────────────────────────────────────────────────────────────────

function ShareSettingsSection({ trip }: Props) {
  return (
    <section className={sectionCls}>
      <h2 className="text-sm font-semibold text-ink">Compartir</h2>
      <ShareSection
        tripId={trip.id}
        shareToken={trip.share_token}
        isPublic={trip.is_public ?? false}
        toggleAction={(next: boolean) => toggleTripPublic(trip.id, next)}
      />
    </section>
  )
}

// ─── Advanced ─────────────────────────────────────────────────────────────────

function AdvancedSection({ trip }: Props) {
  return (
    <section className={sectionCls}>
      <h2 className="text-sm font-semibold text-ink">Avanzado</h2>
      <CloneExportSection
        tripId={trip.id}
        isTemplate={trip.is_template ?? false}
        isPublic={trip.is_public ?? false}
        templateDescription={trip.template_description}
      />
    </section>
  )
}

// ─── Danger zone ──────────────────────────────────────────────────────────────

function DangerSection({ trip }: Props) {
  const [confirming, setConfirming] = useState(false)
  const [pending, startT] = useTransition()
  const router = useRouter()

  const handleDelete = () => {
    startT(async () => {
      try {
        await deleteTripAction(trip.id)
        router.push('/trips')
      } catch (e: any) {
        toast.error(e?.message ?? 'Error al eliminar')
        setConfirming(false)
      }
    })
  }

  return (
    <section className="bg-surface rounded-2xl border border-red-200 dark:border-red-900/40 shadow-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <AlertTriangle size={15} className="text-red-500 flex-shrink-0" />
        <h2 className="text-sm font-semibold text-red-600 dark:text-red-400">Zona de peligro</h2>
      </div>

      <p className="text-sm text-ink-muted">
        Eliminar el viaje borrará permanentemente todos sus días, lugares, hospedaje, vuelos y notas. Esta acción no se puede deshacer.
      </p>

      {!confirming ? (
        <button
          onClick={() => setConfirming(true)}
          className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-red-600 border border-red-200 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
        >
          <Trash2 size={14} />
          Eliminar viaje
        </button>
      ) : (
        <div className="flex items-center gap-3">
          <button
            onClick={handleDelete}
            disabled={pending}
            className="px-4 py-2 bg-red-500 text-white text-sm font-semibold rounded-xl hover:bg-red-600 disabled:opacity-50 transition-colors"
          >
            {pending ? 'Eliminando…' : 'Sí, eliminar definitivamente'}
          </button>
          <button
            onClick={() => setConfirming(false)}
            className="px-4 py-2 text-sm text-ink-muted hover:text-ink transition-colors"
          >
            Cancelar
          </button>
        </div>
      )}
    </section>
  )
}

// ─── Explore opt-in ───────────────────────────────────────────────────────────

function ExploreOptInSection({ trip }: Props) {
  const [optIn,   setOptIn]   = useState(!!trip.opt_in_explore)
  const [pending, startTransition] = useTransition()
  const published = !!trip.template_published_at

  const handleToggle = (next: boolean) => {
    setOptIn(next)
    startTransition(async () => {
      try {
        await setTripOptInExplore(trip.id, next)
        if (next) {
          toast.success(published
            ? 'Opt-in activado'
            : 'Activado · cuando el viaje alcance 5 días, 15 lugares y 80% con foto se publica solo + 1 mes Pro')
        } else {
          toast('Opt-in desactivado · el viaje sigue publicado si ya lo estaba')
        }
      } catch {
        setOptIn(!next)
        toast.error('No se pudo guardar')
      }
    })
  }

  return (
    <section className={sectionCls}>
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center text-violet-500">
          <Sparkles size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-ink">Compartir en /explore</p>
          <p className="text-xs text-ink-muted mt-1 leading-relaxed">
            Inspira a otros viajeros con tu ruta. Si tu viaje pasa el filtro de calidad
            (≥ 5 días, ≥ 15 lugares, ≥ 80% con foto) se publica automáticamente
            <span className="font-semibold text-ink"> · ganas 1 mes de Tabi Pro al publicarse.</span>
            Además, mientras esté activo el opt-in, tu cap de lugares sube de 15 a 50.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
          <input
            type="checkbox"
            checked={optIn}
            onChange={e => handleToggle(e.target.checked)}
            disabled={pending}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-ink/[0.10] peer-checked:bg-violet-500 rounded-full transition-colors relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:after:translate-x-5 peer-disabled:opacity-60" />
        </label>
      </div>

      {published && (
        <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
          <Camera size={14} className="text-emerald-600 dark:text-emerald-300 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">Publicado en /explore</p>
            <p className="text-[11px] text-ink-muted leading-relaxed mt-0.5">
              Tu viaje aparece como plantilla pública. Otros viajeros pueden clonarlo y adaptar fechas.
            </p>
          </div>
        </div>
      )}

      {!published && optIn && (
        <p className="text-[11px] text-ink-faint">
          Aún no se ha publicado — sigue planeando hasta cumplir los criterios.
        </p>
      )}
    </section>
  )
}
