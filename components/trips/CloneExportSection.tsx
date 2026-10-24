'use client'
import { useState, useTransition, useRef, useCallback } from 'react'
import Link from 'next/link'
import { CalendarPlus, Columns2, Copy, Download, Layers, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { cloneTrip, exportTripData, toggleIsTemplate, updateTemplateDescription } from '@/app/actions/trips'
import { buildTripIcs } from '@/lib/trips/ics'
import { track } from '@/lib/analytics'

interface Props {
  tripId: string
  isTemplate: boolean
  isPublic: boolean
  templateDescription?: string | null
}

export function CloneExportSection({ tripId, isTemplate, isPublic, templateDescription }: Props) {
  const [template,  setTemplate]  = useState(isTemplate)
  const [desc,      setDesc]      = useState(templateDescription ?? '')
  const [savedDesc, setSavedDesc] = useState(templateDescription ?? '')
  const descTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [cloningPending,  startClone]    = useTransition()
  const [exportPending,   startExport]   = useTransition()
  const [icsPending,      startIcs]      = useTransition()
  const [templatePending, startTemplate] = useTransition()
  const [descPending,     startDesc]     = useTransition()

  function handleClone() {
    startClone(async () => {
      try { await cloneTrip(tripId) }
      catch (e: any) { toast.error(e?.message ?? 'Error al duplicar') }
    })
  }

  function handleExport() {
    startExport(async () => {
      try {
        const data = await exportTripData(tripId)
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
        const url  = URL.createObjectURL(blob)
        const a    = document.createElement('a')
        a.href     = url
        a.download = `tabi-${data.trip.title.toLowerCase().replace(/\s+/g, '-')}.json`
        a.click()
        URL.revokeObjectURL(url)
        track('trip_exported', { format: 'json' })
        toast.success('Viaje exportado')
      } catch (e: any) {
        toast.error(e?.message ?? 'Error al exportar')
      }
    })
  }

  function handleIcsExport() {
    startIcs(async () => {
      try {
        const data = await exportTripData(tripId)
        const blob = new Blob([buildTripIcs(data)], { type: 'text/calendar;charset=utf-8' })
        const url  = URL.createObjectURL(blob)
        const a    = document.createElement('a')
        a.href     = url
        a.download = `tabi-${data.trip.title.toLowerCase().replace(/\s+/g, '-')}.ics`
        a.click()
        URL.revokeObjectURL(url)
        track('trip_exported', { format: 'ics' })
        toast.success('Calendario exportado · impórtalo en Google Calendar o Apple Calendar')
      } catch (e: any) {
        toast.error(e?.message ?? 'Error al exportar el calendario')
      }
    })
  }

  function handleTemplateToggle(next: boolean) {
    setTemplate(next)
    startTemplate(async () => {
      try {
        await toggleIsTemplate(tripId, next)
        toast.success(next ? 'Publicado como plantilla' : 'Retirado de plantillas')
      } catch (e: any) {
        setTemplate(!next)
        toast.error(e?.message ?? 'Error')
      }
    })
  }

  const saveDesc = useCallback((value: string) => {
    const trimmed = value.trim()
    if (trimmed === savedDesc.trim()) return
    startDesc(async () => {
      try {
        await updateTemplateDescription(tripId, trimmed || null)
        setSavedDesc(trimmed)
        toast.success('Descripción guardada')
      } catch {
        toast.error('Error al guardar descripción')
      }
    })
  }, [savedDesc, tripId])

  const handleDescChange = (v: string) => {
    setDesc(v)
    if (descTimer.current) clearTimeout(descTimer.current)
    descTimer.current = setTimeout(() => saveDesc(v), 800)
  }

  return (
    <div className="space-y-5">
      {/* Clone */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Duplicar viaje</p>
          <p className="text-xs text-ink-muted mt-0.5">Crea una copia con todos los días, lugares y hospedaje.</p>
        </div>
        <button
          onClick={handleClone}
          disabled={cloningPending}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-ink/[0.12] text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50 shrink-0"
        >
          <Copy size={13} />
          {cloningPending ? 'Duplicando…' : 'Duplicar'}
        </button>
      </div>

      <hr className="border-ink/[0.06]" />

      {/* Export */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Exportar como JSON</p>
          <p className="text-xs text-ink-muted mt-0.5">Descarga el itinerario completo para compartir o hacer una copia de seguridad.</p>
        </div>
        <button
          onClick={handleExport}
          disabled={exportPending}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-ink/[0.12] text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50 shrink-0"
        >
          <Download size={13} />
          {exportPending ? 'Exportando…' : 'Exportar'}
        </button>
      </div>

      <hr className="border-ink/[0.06]" />

      {/* Comparar con un JSON (solo escritorio) */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Comparar con un JSON</p>
          <p className="text-xs text-ink-muted mt-0.5">Sube otra versión exportada y quédate con lo mejor de cada una, día a día. Solo en la web de escritorio.</p>
        </div>
        <Link
          href={`/trips/${tripId}/comparar`}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-ink/[0.12] text-ink hover:bg-surface-subtle transition-colors shrink-0"
        >
          <Columns2 size={13} />
          Comparar
        </Link>
      </div>

      <hr className="border-ink/[0.06]" />

      {/* Calendar (.ics) export */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Añadir al calendario</p>
          <p className="text-xs text-ink-muted mt-0.5">Descarga un archivo .ics con días, vuelos y check-ins para Google Calendar o Apple Calendar.</p>
        </div>
        <button
          onClick={handleIcsExport}
          disabled={icsPending}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-ink/[0.12] text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50 shrink-0"
        >
          <CalendarPlus size={13} />
          {icsPending ? 'Generando…' : 'Calendario'}
        </button>
      </div>

      <hr className="border-ink/[0.06]" />

      {/* Print / PDF */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Imprimir o guardar en PDF</p>
          <p className="text-xs text-ink-muted mt-0.5">Versión limpia del itinerario para llevar en papel o como PDF.</p>
        </div>
        <button
          onClick={() => { track('trip_exported', { format: 'print' }); window.open(`/trips/${tripId}/print`, '_blank', 'noopener,noreferrer') }}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-ink/[0.12] text-ink hover:bg-surface-subtle transition-colors shrink-0"
        >
          <Printer size={13} />
          Imprimir
        </button>
      </div>

      <hr className="border-ink/[0.06]" />

      {/* Template toggle */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Publicar como plantilla</p>
          <p className="text-xs text-ink-muted mt-0.5">
            Aparecerá en el catálogo público para que otros viajeros puedan usarlo como base.
            {template && !isPublic && ' (activará también "Compartir viaje")'}
          </p>
        </div>
        <button
          role="switch"
          aria-checked={template}
          onClick={() => handleTemplateToggle(!template)}
          disabled={templatePending}
          className={`relative w-10 h-5 rounded-full transition-colors shrink-0 disabled:opacity-50 ${template ? 'bg-brand-400' : 'bg-ink/[0.15]'}`}
        >
          <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${template ? 'translate-x-5' : 'translate-x-0'}`} />
        </button>
      </div>

      {template && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl px-3 py-2">
            <Layers size={13} />
            Este viaje aparece en el catálogo público en <span className="font-semibold">/templates</span>
          </div>

          {/* Template description */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink-muted">
              Descripción de la plantilla
              {descPending && <span className="ml-1 text-ink-faint/60">(guardando…)</span>}
            </label>
            <textarea
              value={desc}
              onChange={e => handleDescChange(e.target.value)}
              rows={3}
              placeholder="Describe el estilo del viaje, qué incluye, para qué tipo de viajero es ideal…"
              className="w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint resize-none"
            />
          </div>
        </div>
      )}
    </div>
  )
}
