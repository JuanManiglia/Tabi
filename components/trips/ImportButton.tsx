'use client'
import { useRef, useTransition } from 'react'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { importTrip } from '@/app/actions/trips'

export function ImportButton() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [pending, startTransition] = useTransition()

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      startTransition(async () => {
        try {
          const data = JSON.parse(reader.result as string)
          await importTrip(data)
        } catch (err: any) {
          toast.error(err?.message ?? 'Fichero inválido')
        }
      })
    }
    reader.readAsText(file)
    // reset so same file can be re-selected
    e.target.value = ''
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="sr-only"
        onChange={handleFile}
      />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={pending}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-ink/[0.12] text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors disabled:opacity-50"
      >
        <Upload size={13} />
        {pending ? 'Importando…' : 'Importar viaje'}
      </button>
    </>
  )
}
