'use client'
import { useRef, useState, useCallback } from 'react'
import { UploadCloud } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isTripExportData, type TripExportData } from '@/lib/trips/export'

const MAX_BYTES = 8 * 1024 * 1024

/** Lee y valida un archivo del formato de "Exportar". Devuelve el JSON o un error legible. */
export async function readProposalFile(file: File): Promise<{ ok: true; data: TripExportData } | { ok: false; error: string }> {
  if (file.size > MAX_BYTES) return { ok: false, error: 'El archivo pesa demasiado (máximo 8 MB).' }
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    return { ok: false, error: 'No es un JSON válido. Sube el archivo que exportaste desde Tabi.' }
  }
  if (!isTripExportData(raw)) {
    return { ok: false, error: 'Este JSON no tiene el formato de Exportar de Tabi (versión 1).' }
  }
  if (raw.days.length === 0 || !raw.days.every(d => d && Array.isArray(d.places))) {
    return { ok: false, error: 'El archivo no trae días con paradas que comparar.' }
  }
  return { ok: true, data: raw }
}

interface Props {
  onLoaded: (data: TripExportData, fileName: string) => void
}

/** Pantalla 1 del mockup: dropzone + "Elegir JSON…". */
export function UploadCard({ onLoaded }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFile = useCallback(async (file: File | undefined) => {
    if (!file) return
    const res = await readProposalFile(file)
    if (!res.ok) { setError(res.error); return }
    setError(null)
    onLoaded(res.data, file.name)
  }, [onLoaded])

  return (
    <div className="max-w-[560px] w-full bg-surface rounded-2xl shadow-card px-7 py-[26px]">
      <span className="inline-flex w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-400/15 text-brand-600 dark:text-brand-300 items-center justify-center">
        <UploadCloud size={26} strokeWidth={1.75} aria-hidden />
      </span>
      <h2 className="mt-3.5 font-display text-2xl font-bold leading-tight">Compara otra versión de tu viaje</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
        Sube el JSON que exportaste desde Tabi (o convertiste desde Wanderlog). Verás cada día lado a lado y decidirás qué te quedas, día a día o parada a parada.
      </p>
      <div
        onDragOver={e => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); void handleFile(e.dataTransfer.files?.[0]) }}
        className={cn(
          'mt-4 border-[1.5px] border-dashed rounded-[14px] p-4 flex flex-col items-center gap-2.5 text-[12.5px] text-ink-muted bg-surface-muted transition-colors',
          over ? 'border-brand-400 bg-brand-50 dark:bg-brand-400/10' : 'border-ink/[0.12]',
        )}
      >
        <span>Arrastra el archivo aquí o elígelo</span>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center justify-center h-9 px-3.5 rounded-xl bg-surface text-ink text-[13px] font-semibold ring-1 ring-ink/[0.12] hover:bg-surface-subtle transition-colors"
        >
          Elegir JSON…
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={e => { void handleFile(e.target.files?.[0]); e.target.value = '' }}
        />
      </div>
      {error && <p role="alert" className="mt-3 text-xs font-medium text-red-700 dark:text-red-300">{error}</p>}
      <ul className="mt-3.5 flex flex-col gap-1.5 text-[12.5px] text-ink-muted">
        {[
          'Solo se comparan los días y sus paradas',
          'Nada cambia hasta que aceptes un día',
          'Cada aceptación se guarda en el historial para volver atrás',
        ].map(t => (
          <li key={t} className="flex items-center gap-2">
            <span className="w-[5px] h-[5px] rounded-full bg-ink-faint flex-none" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}
