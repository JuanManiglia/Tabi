'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Backpack, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  getChecklist, addChecklistItem, toggleChecklistItem, deleteChecklistItem, generatePackingList,
  type ChecklistItem,
} from '@/app/actions/checklist'
import { track } from '@/lib/analytics'

// Checklist de equipaje dentro de "Antes de viajar". La IA la rellena según
// destino, fechas y clima típico; el usuario añade/marca/borra a mano.

const GROUP_ORDER = ['Documentos', 'Ropa', 'Salud y aseo', 'Tecnología', 'Otros']

export function PackingSection({ tripId, destination, startDate, endDate, canEdit }: {
  tripId: string
  destination: string
  startDate: string | null
  endDate: string | null
  /** Ronda I — false para un colaborador 'viewer': sin generar/añadir/marcar/borrar. */
  canEdit: boolean
}) {
  const [items,      setItems]      = useState<ChecklistItem[]>([])
  const [available,  setAvailable]  = useState(true)
  const [loading,    setLoading]    = useState(true)
  const [generating, setGenerating] = useState(false)
  const [newLabel,   setNewLabel]   = useState('')

  const reload = useCallback(async () => {
    try {
      const res = await getChecklist(tripId)
      setAvailable(res.available)
      setItems(res.items)
    } catch { /* keep previous */ }
    finally { setLoading(false) }
  }, [tripId])

  useEffect(() => { reload() }, [reload])

  const grouped = useMemo(() => {
    const byGroup = new Map<string, ChecklistItem[]>()
    for (const it of items) {
      const g = it.group_label ?? 'Otros'
      byGroup.set(g, [...(byGroup.get(g) ?? []), it])
    }
    return Array.from(byGroup.entries()).sort((a, b) => {
      const ia = GROUP_ORDER.indexOf(a[0]), ib = GROUP_ORDER.indexOf(b[0])
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
  }, [items])

  const done  = items.filter(i => i.checked).length
  const total = items.length

  const generate = async () => {
    setGenerating(true)
    try {
      const res = await generatePackingList({ tripId, destination, startDate, endDate })
      if (!res) { toast.error('La lista con IA es una función Pro'); return }
      if (res.added === 0) { toast('Nada nuevo que añadir'); return }
      track('packing_generated', { added: res.added })
      toast.success(`${res.added} cosas añadidas a tu equipaje`)
      reload()
    } catch {
      toast.error('No se pudo generar la lista')
    } finally {
      setGenerating(false)
    }
  }

  const toggle = async (item: ChecklistItem) => {
    // Optimistic — revert on failure
    setItems(prev => prev.map(i => (i.id === item.id ? { ...i, checked: !item.checked } : i)))
    const ok = await toggleChecklistItem(item.id, tripId, !item.checked)
    if (!ok) {
      setItems(prev => prev.map(i => (i.id === item.id ? { ...i, checked: item.checked } : i)))
      toast.error('No se pudo guardar')
    }
  }

  const add = async () => {
    const label = newLabel.trim()
    if (!label) return
    setNewLabel('')
    const item = await addChecklistItem(tripId, label)
    if (!item) { toast.error('No se pudo añadir'); setNewLabel(label); return }
    setItems(prev => [...prev, item])
  }

  const remove = async (item: ChecklistItem) => {
    setItems(prev => prev.filter(i => i.id !== item.id))
    const ok = await deleteChecklistItem(item.id, tripId)
    if (!ok) { setItems(prev => [...prev, item]); toast.error('No se pudo eliminar') }
  }

  if (loading) return null

  if (!available) {
    return (
      <section className="space-y-3">
        <div className="rounded-2xl border border-dashed border-ink/[0.12] bg-surface p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Backpack size={14} className="text-ink-faint" /> Equipaje</p>
          <p className="text-xs text-ink-muted mt-1">
            Esta función necesita la migración <span className="font-mono">024_packing_checklist.sql</span> en Supabase.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Backpack size={14} className="text-ink-faint" />
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-faint">Equipaje</h3>
          {total > 0 && (
            <span className="text-[11px] font-semibold text-ink-muted tabular-nums">{done}/{total}</span>
          )}
        </div>
        {canEdit && (
          <button
            onClick={generate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-2.5 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-muted text-ink-muted border border-ink/[0.08] transition-colors disabled:opacity-60"
          >
            {generating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {total === 0 ? 'Generar con IA' : 'Completar con IA'}
          </button>
        )}
      </div>

      {/* Progress */}
      {total > 0 && (
        <div className="h-1.5 bg-surface-subtle rounded-full overflow-hidden">
          <div
            className="h-full bg-brand-400 rounded-full transition-all duration-300"
            style={{ width: `${total ? (done / total) * 100 : 0}%` }}
          />
        </div>
      )}

      {total === 0 ? (
        <div className="rounded-2xl border border-ink/[0.06] bg-surface p-4">
          <p className="text-[12.5px] text-ink-muted text-balance">
            Genera tu lista de equipaje con IA — adaptada a {destination || 'tu destino'}, a las fechas y al clima de la temporada — o añade cosas a mano abajo.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-ink/[0.06] bg-surface overflow-hidden">
          {grouped.map(([group, groupItems]) => (
            <div key={group}>
              <p className="px-3.5 pt-3 pb-1 text-[10.5px] font-bold uppercase tracking-widest text-ink-faint">
                {group}
              </p>
              {groupItems.map(item => (
                <div key={item.id} className="flex items-center gap-2.5 px-3.5 py-1.5 group">
                  <button
                    onClick={() => canEdit && toggle(item)}
                    disabled={!canEdit}
                    role="checkbox"
                    aria-checked={item.checked}
                    className={cn(
                      'w-[18px] h-[18px] rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors',
                      item.checked ? 'bg-brand-400 border-brand-400' : 'border-ink/[0.18] hover:border-brand-400/60',
                    )}
                  >
                    {item.checked && (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                        <path d="M1.5 5.5L4 8L8.5 2.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                  <button
                    onClick={() => canEdit && toggle(item)}
                    disabled={!canEdit}
                    className={cn(
                      'flex-1 text-left text-[13px] leading-snug transition-colors',
                      item.checked ? 'text-ink-faint line-through' : 'text-ink',
                    )}
                  >
                    {item.label}
                  </button>
                  {canEdit && (
                    <button
                      onClick={() => remove(item)}
                      title="Eliminar"
                      className="p-1 rounded-lg text-ink-faint/40 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
          <div className="h-2" />
        </div>
      )}

      {/* Add item */}
      {canEdit && (
        <div className="flex gap-2">
          <input
            value={newLabel}
            onChange={e => setNewLabel(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }}
            placeholder="Añadir a la lista…"
            className="flex-1 px-3 py-2 text-[13px] bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
          />
          <button
            onClick={add}
            disabled={!newLabel.trim()}
            aria-label="Añadir"
            className="px-3 py-2 bg-brand-400 text-white rounded-xl disabled:opacity-40 hover:bg-brand-500 transition-colors"
          >
            <Plus size={16} />
          </button>
        </div>
      )}
    </section>
  )
}
