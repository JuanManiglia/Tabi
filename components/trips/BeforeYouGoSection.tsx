'use client'
import { useState, useEffect, useMemo, useRef } from 'react'
import {
  ExternalLink, Upload, Check, Loader2, Trash2, CalendarClock,
  Sparkles, ClipboardCheck, Image as ImageIcon, RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type TripWithStatus } from '@/lib/trips/queries'
import {
  entrySystemsForTrip, bookingTimelineForTrip, tipsForTrip, bookingDeadline,
  type EntrySystem, type BookingItem, type Tip,
} from '@/lib/travel/prep'
import { getEntryDocs, upsertEntryDoc, deleteEntryDoc, type EntryDoc } from '@/app/actions/entryDocs'
import { generatePrepGuide, type PrepGuide } from '@/app/actions/ai'
import { cacheGet, cacheSet } from '@/lib/cache/clientStore'
import { PackingSection } from './PackingSection'

const PREP_NS  = 'prepguide'
const PREP_TTL = 30 * 24 * 60 * 60 * 1000

// ─── Image compression (keeps the saved QR small enough to store inline) ────────

function compressImage(file: File, maxSize: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new window.Image()
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) { reject(new Error('no-ctx')); return }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.onerror = () => reject(new Error('bad-image'))
      img.src = reader.result as string
    }
    reader.onerror = () => reject(new Error('bad-file'))
    reader.readAsDataURL(file)
  })
}

// ─── Booking timeline helpers ───────────────────────────────────────────────────

function antelacionLabel(daysBefore: number): string {
  if (daysBefore >= 350) return '≈1 año antes'
  if (daysBefore >= 60 && daysBefore % 30 <= 2) return `${Math.round(daysBefore / 30)} meses antes`
  return `${daysBefore} días antes`
}

const fmtDate = (d: Date) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

// ─── Main section ───────────────────────────────────────────────────────────────

export function BeforeYouGoSection({ trip, canEdit }: { trip: TripWithStatus; canEdit: boolean }) {
  const dests    = trip.destinations
  const systems  = useMemo(() => entrySystemsForTrip(dests), [dests])
  const baseTimeline = useMemo(() => bookingTimelineForTrip(dests), [dests])
  const baseTips     = useMemo(() => tipsForTrip(dests), [dests])
  const arrival  = trip.start_date ?? null

  const destText = useMemo(
    () => dests.map(d => d.city).filter(Boolean).join(', ') || trip.title,
    [dests, trip.title],
  )
  const destKey = destText.trim().toLowerCase()

  // AI-tailored prep. Falls back to the static knowledge base when absent.
  const [ai, setAi]             = useState<PrepGuide | null>(null)
  const [aiLoading, setAiLoading] = useState(false)

  useEffect(() => {
    if (!destKey) return
    const cached = cacheGet<PrepGuide>(PREP_NS, destKey)
    if (cached) { setAi(cached); return }
    let cancelled = false
    setAiLoading(true)
    generatePrepGuide({ destination: destText, startDate: trip.start_date, endDate: trip.end_date })
      .then(g => { if (!cancelled && g) { setAi(g); cacheSet(PREP_NS, destKey, g, PREP_TTL) } })
      .catch(() => { /* keep static fallback */ })
      .finally(() => { if (!cancelled) setAiLoading(false) })
    return () => { cancelled = true }
  }, [destKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const regenerate = async () => {
    setAiLoading(true)
    try {
      const g = await generatePrepGuide({ destination: destText, startDate: trip.start_date, endDate: trip.end_date, fresh: true })
      if (g) { setAi(g); cacheSet(PREP_NS, destKey, g, PREP_TTL); toast.success('Actualizado con IA') }
      else toast.error('La guía con IA es una función Pro')
    } catch {
      toast.error('No se pudo regenerar')
    } finally {
      setAiLoading(false)
    }
  }

  const timeline: BookingItem[] = ai
    ? ai.timeline.map((t, i) => ({ id: `ai-t-${i}`, ...t }))
    : baseTimeline
  const tips: Tip[] = ai
    ? ai.tips.map((t, i) => ({ id: `ai-${i}`, ...t }))
    : baseTips

  const [docs, setDocs]       = useState<Record<string, EntryDoc>>({})
  const [loading, setLoading] = useState(systems.length > 0)

  useEffect(() => {
    if (systems.length === 0) { setLoading(false); return }
    let cancelled = false
    // try/finally guarantees the spinner always clears — even if the server
    // action throws synchronously or rejects (otherwise it can hang forever).
    ;(async () => {
      try {
        const rows = await getEntryDocs(trip.id)
        if (cancelled) return
        const map: Record<string, EntryDoc> = {}
        rows.forEach(r => { map[r.system] = r })
        setDocs(map)
      } catch {
        /* leave docs empty; cards still render with the upload prompt */
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [trip.id, systems.length])

  const onDocChange = (system: string, doc: EntryDoc) => setDocs(prev => ({ ...prev, [system]: doc }))
  const onDocRemove = (system: string) => setDocs(prev => { const n = { ...prev }; delete n[system]; return n })

  const now = new Date()

  return (
    <div className="max-w-2xl mx-auto space-y-9">

      {/* ── Intro ─────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck size={18} className="text-brand-400 flex-shrink-0" />
            <h2 className="font-display text-display-xs font-bold text-ink truncate">Antes de viajar</h2>
            {ai && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-500 flex-shrink-0">
                <Sparkles size={9} /> IA
              </span>
            )}
          </div>
          <button
            onClick={regenerate}
            disabled={aiLoading}
            title="Regenerar con IA (a tu destino)"
            className="flex-shrink-0 inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-muted text-ink-muted border border-ink/[0.08] transition-colors disabled:opacity-60"
          >
            {aiLoading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            {ai ? 'Regenerar' : 'Generar con IA'}
          </button>
        </div>
        <p className="text-sm text-ink-muted text-balance">
          {ai
            ? `Preparativos a medida de ${destText} generados por IA — con fechas calculadas para tu viaje.`
            : 'Cuanto antes reserves, mejor. Esto es lo que conviene preparar — con fechas calculadas para tu viaje.'}
        </p>
      </div>

      {/* ── Entry documents ───────────────────────────── */}
      {systems.length > 0 && (
        <section className="space-y-3">
          <SectionTitle icon="🛂" title="Entrada al país" />
          {loading ? (
            <div className="flex items-center gap-2 text-ink-faint text-sm py-4">
              <Loader2 size={15} className="animate-spin" /> Cargando…
            </div>
          ) : (
            systems.map(sys => (
              <EntryDocCard
                key={sys.id}
                tripId={trip.id}
                system={sys}
                arrival={arrival}
                doc={docs[sys.id] ?? null}
                onChange={onDocChange}
                onRemove={onDocRemove}
                canEdit={canEdit}
              />
            ))
          )}
        </section>
      )}

      {/* ── Booking timeline ──────────────────────────── */}
      <section className="space-y-3">
        <SectionTitle icon="📅" title="Reserva con antelación" />
        <div className="rounded-2xl border border-ink/[0.06] bg-surface overflow-hidden divide-y divide-ink/[0.05]">
          {timeline.map(item => {
            const deadline = bookingDeadline(arrival, item.daysBefore)
            const daysToGo = deadline ? Math.ceil((deadline.getTime() - now.getTime()) / 86_400_000) : null
            const urgent   = daysToGo !== null && daysToGo <= 0
            const soon     = daysToGo !== null && daysToGo > 0 && daysToGo <= 14
            return (
              <div key={item.id} className="flex items-center gap-3 px-3.5 py-3">
                <span className="text-xl flex-shrink-0 w-7 text-center leading-none">{item.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-semibold text-ink leading-tight">{item.label}</p>
                  <p className="text-[11.5px] text-ink-faint leading-tight mt-0.5">{item.detail}</p>
                </div>
                <div className="flex-shrink-0 text-right">
                  <p className="text-[11px] font-semibold text-ink-muted whitespace-nowrap">{antelacionLabel(item.daysBefore)}</p>
                  {deadline && (
                    <p className={cn(
                      'text-[11px] font-medium whitespace-nowrap mt-0.5 inline-flex items-center gap-1',
                      urgent ? 'text-red-500' : soon ? 'text-amber-500' : 'text-ink-faint',
                    )}>
                      {urgent ? '¡Ya toca!' : `antes del ${fmtDate(deadline)}`}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {!arrival && (
          <p className="text-[11px] text-ink-faint px-1">
            Añade fechas al viaje para ver la fecha límite de cada reserva.
          </p>
        )}
      </section>

      {/* ── Equipaje (checklist) ──────────────────────── */}
      <PackingSection
        tripId={trip.id}
        destination={destText}
        startDate={trip.start_date}
        endDate={trip.end_date}
        canEdit={canEdit}
      />

      {/* ── Tips ──────────────────────────────────────── */}
      <section className="space-y-3">
        <SectionTitle icon="💡" title="Consejos para el destino" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {tips.map(tip => (
            <div key={tip.id} className="flex items-start gap-2.5 rounded-2xl border border-ink/[0.06] bg-surface p-3">
              <span className="text-lg flex-shrink-0 leading-none mt-0.5">{tip.emoji}</span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-ink leading-tight">{tip.title}</p>
                <p className="text-[11.5px] text-ink-faint leading-snug mt-0.5">{tip.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <p className="flex items-center gap-1.5 text-[11px] text-ink-faint justify-center pt-1 text-center text-balance">
        <Sparkles size={11} className="text-brand-400 flex-shrink-0" />
        {ai ? 'Sugerido por IA · puede contener errores. Verifica horarios y reservas.' : 'Planifica con tiempo y disfruta del viaje sin estrés.'}
      </p>
    </div>
  )
}

// ─── Helpers ────────────────────────────────────────────────────────────────────

function SectionTitle({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-base leading-none">{icon}</span>
      <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-faint">{title}</h3>
    </div>
  )
}

// ─── Entry document card ─────────────────────────────────────────────────────────

function EntryDocCard({
  tripId, system, arrival, doc, onChange, onRemove, canEdit,
}: {
  tripId:   string
  system:   EntrySystem
  arrival:  string | null
  doc:      EntryDoc | null
  onChange: (system: string, doc: EntryDoc) => void
  onRemove: (system: string) => void
  canEdit:  boolean
}) {
  const [busy, setBusy]       = useState(false)
  const [refInput, setRefInput] = useState(doc?.reference ?? '')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setRefInput(doc?.reference ?? '') }, [doc?.reference])

  const done = doc?.status === 'done'
  const arrivalLabel = arrival
    ? new Date(arrival + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
    : null

  const save = async (patch: { status?: 'pending' | 'done'; qrImage?: string | null; reference?: string | null }) => {
    setBusy(true)
    try {
      const updated = await upsertEntryDoc({ tripId, system: system.id, ...patch })
      onChange(system.id, updated)
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar')
      return false
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Sube una imagen del QR'); return }
    setBusy(true)
    try {
      const dataUrl = await compressImage(file, 1000, 0.8)
      const updated = await upsertEntryDoc({ tripId, system: system.id, qrImage: dataUrl, status: 'done' })
      onChange(system.id, updated)
      toast.success('QR guardado para el día de llegada')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el QR')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteEntryDoc(tripId, system.id)
      onRemove(system.id)
    } catch {
      toast.error('No se pudo quitar')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-ink/[0.06] bg-surface shadow-card overflow-hidden">
      {/* Header */}
      <div className="flex items-start gap-3 p-4">
        <span className="text-2xl flex-shrink-0 leading-none">{system.flag}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold text-ink">{system.name}</p>
            {done && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <Check size={9} /> Listo{arrivalLabel ? ` · ${arrivalLabel}` : ''}
              </span>
            )}
          </div>
          <p className="text-[12px] text-ink-muted leading-snug mt-1">{system.blurb}</p>
          <p className="flex items-center gap-1.5 text-[11px] text-ink-faint mt-1.5">
            <CalendarClock size={11} className="flex-shrink-0" />
            {system.whenHint}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="px-4 pb-4 space-y-3">
        <a
          href={system.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-[13px] font-semibold bg-brand-400 text-white hover:bg-brand-500 transition-colors"
        >
          <ExternalLink size={14} />
          Abrir {system.name}
        </a>

        {!canEdit ? (
          doc?.qr_image ? (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-subtle border border-ink/[0.06]">
              <a href={doc.qr_image} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={doc.qr_image} alt={system.docLabel} className="w-20 h-20 rounded-lg object-contain bg-white p-1" />
              </a>
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold text-ink">{system.docLabel}</p>
                <p className="text-[11px] text-ink-faint mt-0.5">Toca para ampliarlo en el aeropuerto.</p>
              </div>
            </div>
          ) : doc?.reference ? (
            <p className="text-[13px] text-ink-muted px-1">{system.docLabel}: {doc.reference}</p>
          ) : null
        ) : system.producesQr ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f) }}
            />
            {doc?.qr_image ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-subtle border border-ink/[0.06]">
                <a href={doc.qr_image} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={doc.qr_image} alt={system.docLabel} className="w-20 h-20 rounded-lg object-contain bg-white p-1" />
                </a>
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-semibold text-ink">{system.docLabel}</p>
                  <p className="text-[11px] text-ink-faint mt-0.5">Toca para ampliarlo en el aeropuerto.</p>
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      onClick={() => fileRef.current?.click()}
                      disabled={busy}
                      className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-surface hover:bg-surface-muted text-ink-muted border border-ink/[0.08] transition-colors"
                    >
                      Cambiar
                    </button>
                    <button
                      onClick={remove}
                      disabled={busy}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full text-ink-faint hover:text-red-500 transition-colors"
                    >
                      {busy ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Quitar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="flex flex-col items-center justify-center gap-1.5 w-full py-4 rounded-xl border-2 border-dashed border-ink/[0.1] hover:border-brand-400/40 text-ink-muted hover:text-brand-400 transition-colors"
              >
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                <span className="text-[12.5px] font-semibold">Guardar mi QR</span>
                <span className="text-[10.5px] text-ink-faint flex items-center gap-1">
                  <ImageIcon size={10} /> Sube una captura del QR para tenerlo a mano
                </span>
              </button>
            )}
          </>
        ) : (
          <div className="space-y-2">
            <input
              value={refInput}
              onChange={e => setRefInput(e.target.value)}
              placeholder={`${system.docLabel} (opcional)`}
              className="w-full px-3 py-2.5 text-[13px] bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
            />
            <div className="flex gap-2">
              <button
                onClick={() => save({ status: 'done', reference: refInput.trim() || null })}
                disabled={busy}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12.5px] font-semibold transition-colors',
                  done ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-surface-subtle hover:bg-surface-muted text-ink-muted border border-ink/[0.08]',
                )}
              >
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                {done ? 'Hecho' : 'Marcar como hecho'}
              </button>
              {(done || doc) && (
                <button
                  onClick={remove}
                  disabled={busy}
                  className="px-3 py-2 rounded-xl text-ink-faint hover:text-red-500 hover:bg-red-500/5 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
