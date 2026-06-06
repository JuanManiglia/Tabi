'use client'
import { useState, useRef, useEffect } from 'react'
import { Plus, X, Search } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type PlaceCategory } from '@/lib/trips/places'
import { createPlace } from '@/app/actions/places'
import { CATEGORIES } from './categoryConfig'

interface Props {
  tripId: string
  dayId: string
  maxSortOrder: number
  onAdded: (place: { id: string; title: string; category: PlaceCategory; sort_order: number }) => void
  /** When true the form is open from mount, used by the "+ insertar" affordance in SegmentConnector */
  autoFocus?: boolean
  onCancel?: () => void
}

export function AddPlaceInline({ tripId, dayId, maxSortOrder, onAdded, autoFocus, onCancel }: Props) {
  const [open, setOpen] = useState(autoFocus ?? false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<PlaceCategory>('attraction')
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (open) inputRef.current?.focus() }, [open])

  const handleSubmit = async () => {
    const trimmed = title.trim()
    if (!trimmed) return
    setLoading(true)
    try {
      const { id } = await createPlace({ tripId, dayId, title: trimmed, category, maxSortOrder })
      onAdded({ id, title: trimmed, category, sort_order: maxSortOrder + 1 })
      setTitle('')
      setCategory('attraction')
      setOpen(false)
    } catch {
      toast.error('No se pudo añadir la actividad')
    } finally {
      setLoading(false)
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 w-full px-3 py-2 text-sm text-ink-faint hover:text-brand-400 hover:bg-brand-50 rounded-xl transition-colors"
      >
        <Plus size={15} />
        Añadir actividad
      </button>
    )
  }

  return (
    <div className="rounded-xl border border-brand-400/30 bg-brand-50/50 p-3 space-y-2">
      {/* Category selector */}
      <div className="flex gap-1 flex-wrap">
        {CATEGORIES.map(([key, cfg]) => {
          const Icon = cfg.icon
          return (
            <button
              key={key}
              onClick={() => setCategory(key)}
              className={cn(
                'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium transition-colors',
                category === key ? `${cfg.bg} ${cfg.text}` : 'text-ink-faint hover:text-ink hover:bg-surface-subtle'
              )}
            >
              <Icon size={12} />
              {cfg.label}
            </button>
          )
        })}
      </div>

      {/* Title input */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); handleSubmit() }
              if (e.key === 'Escape') { setOpen(false); setTitle(''); onCancel?.() }
            }}
            placeholder="Nombre o pega un enlace…"
            className="w-full pl-3 pr-9 py-2 text-sm bg-surface border border-ink/10 rounded-lg text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-400/30 focus:border-brand-400 transition-colors"
          />
          {title.trim().length >= 2 && (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(title.trim())}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Buscar en Google Maps"
              className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-ink-faint hover:text-brand-400 hover:bg-brand-50 transition-colors"
            >
              <Search size={13} />
            </a>
          )}
        </div>
        <button
          onClick={handleSubmit}
          disabled={!title.trim() || loading}
          className="px-3 py-2 bg-brand-400 text-white text-sm font-semibold rounded-lg hover:bg-brand-500 disabled:opacity-40 transition-colors"
          aria-label="Añadir"
        >
          {loading ? (
            <span className="w-4 h-4 block rounded-full border-2 border-white/30 border-t-white animate-spin" />
          ) : (
            <Plus size={16} />
          )}
        </button>
        <button
          onClick={() => { setOpen(false); setTitle(''); onCancel?.() }}
          className="px-2 py-2 text-ink-faint hover:text-red-500 rounded-lg bg-surface border border-ink/10 hover:border-red-200 hover:bg-red-50 transition-colors"
          aria-label="Descartar"
          title="Descartar"
        >
          <X size={16} />
        </button>
      </div>
      <p className="text-[10.5px] text-ink-faint">
        Tip: escribe y tap <Search size={9} className="inline -mt-0.5" /> para confirmar el lugar exacto en Google Maps.
      </p>
    </div>
  )
}
