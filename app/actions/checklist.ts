'use server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@/lib/supabase/server'
import { enforceQuota } from '@/lib/subscriptions/server'

// Checklist de equipaje — ver supabase/migrations/024_packing_checklist.sql.
// Cast (sb as any): las tablas nuevas no están en los tipos generados.

export type ChecklistItem = {
  id: string
  label: string
  group_label: string | null
  checked: boolean
  sort_order: number
}

export async function getChecklist(tripId: string): Promise<{ available: boolean; items: ChecklistItem[] }> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_checklist_items')
    .select('id, label, group_label, checked, sort_order')
    .eq('trip_id', tripId)
    .order('sort_order')
  if (error) return { available: false, items: [] } // pre-migración
  return { available: true, items: (data ?? []) as ChecklistItem[] }
}

export async function addChecklistItem(
  tripId: string, label: string, groupLabel?: string | null,
): Promise<ChecklistItem | null> {
  const trimmed = label.trim()
  if (!trimmed) return null
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_checklist_items')
    .insert({ trip_id: tripId, label: trimmed, group_label: groupLabel ?? null, sort_order: Date.now() % 1_000_000 })
    .select('id, label, group_label, checked, sort_order')
    .single()
  return error ? null : (data as ChecklistItem)
}

export async function toggleChecklistItem(itemId: string, tripId: string, checked: boolean): Promise<boolean> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_checklist_items')
    .update({ checked })
    .eq('id', itemId)
    .eq('trip_id', tripId)
  return !error
}

export async function deleteChecklistItem(itemId: string, tripId: string): Promise<boolean> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_checklist_items')
    .delete()
    .eq('id', itemId)
    .eq('trip_id', tripId)
  return !error
}

/**
 * Genera la lista de equipaje con IA según destino, fechas y clima típico de
 * la temporada. Añade solo lo que no exista ya (case-insensitive). Pro-only
 * vía la cuota de IA (igual que el resto de features de IA).
 */
export async function generatePackingList(input: {
  tripId: string
  destination: string
  startDate: string | null
  endDate: string | null
}): Promise<{ added: number } | null> {
  if (!(await enforceQuota('ai'))) return null

  const days = input.startDate && input.endDate
    ? Math.max(1, Math.round((new Date(input.endDate).getTime() - new Date(input.startDate).getTime()) / 86_400_000) + 1)
    : null
  const month = input.startDate
    ? new Date(input.startDate + 'T00:00:00').toLocaleDateString('es-ES', { month: 'long' })
    : null

  const client = new Anthropic()
  const msg = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content:
        `Lista de equipaje para un viaje a ${input.destination}` +
        (days ? ` de ${days} días` : '') +
        (month ? ` en ${month}` : '') +
        `. Ten en cuenta el clima típico del destino en esas fechas (lluvia, frío, calor), ` +
        `el enchufe/adaptador del país y particularidades locales (efectivo, normas de vestimenta, etc.). ` +
        `Responde SOLO con JSON válido, sin texto extra: ` +
        `{"groups":[{"label":"Documentos","items":["..."]},{"label":"Ropa","items":["..."]},` +
        `{"label":"Salud y aseo","items":["..."]},{"label":"Tecnología","items":["..."]},{"label":"Otros","items":["..."]}]} ` +
        `— entre 20 y 35 ítems en total, en español, concretos y específicos del destino y la temporada ` +
        `(cantidades cuando aplique, p. ej. "Camisetas (5)").`,
    }],
  })

  const text  = msg.content[0].type === 'text' ? msg.content[0].text : '{}'
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return { added: 0 }

  let groups: Array<{ label: string; items: string[] }>
  try {
    const parsed = JSON.parse(match[0]) as { groups?: Array<{ label: string; items: string[] }> }
    groups = (parsed.groups ?? []).filter(g => g?.label && Array.isArray(g.items))
  } catch {
    return { added: 0 }
  }

  const supabase = await createClient()
  const sb = supabase as any
  const { data: existing } = await sb
    .from('trip_checklist_items').select('label').eq('trip_id', input.tripId)
  const seen = new Set(((existing ?? []) as Array<{ label: string }>).map(r => r.label.trim().toLowerCase()))

  const rows: Array<{ trip_id: string; label: string; group_label: string; sort_order: number }> = []
  let sort = 0
  for (const g of groups) {
    for (const item of g.items.slice(0, 15)) {
      const label = String(item).trim()
      if (!label || seen.has(label.toLowerCase())) continue
      seen.add(label.toLowerCase())
      rows.push({ trip_id: input.tripId, label, group_label: g.label, sort_order: sort++ })
    }
  }
  if (rows.length === 0) return { added: 0 }

  const { error } = await sb.from('trip_checklist_items').insert(rows)
  return { added: error ? 0 : rows.length }
}
