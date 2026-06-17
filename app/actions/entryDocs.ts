'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export interface EntryDoc {
  id:        string
  trip_id:   string
  system:    string
  status:    'pending' | 'done'
  qr_image:  string | null
  reference: string | null
  notes:     string | null
}

export async function getEntryDocs(tripId: string): Promise<EntryDoc[]> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_entry_docs')
    .select('id, trip_id, system, status, qr_image, reference, notes')
    .eq('trip_id', tripId)
  if (error) return []
  return (data ?? []) as EntryDoc[]
}

export async function upsertEntryDoc(input: {
  tripId:     string
  system:     string
  status?:    'pending' | 'done'
  qrImage?:   string | null
  reference?: string | null
  notes?:     string | null
}): Promise<EntryDoc> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  // Guardrail against a runaway base64 payload (compressed QR ≈ 30–70 KB).
  if (input.qrImage && input.qrImage.length > 400_000) {
    throw new Error('La imagen del QR es demasiado grande')
  }

  const patch: Record<string, unknown> = { trip_id: input.tripId, system: input.system }
  if (input.status    !== undefined) patch.status    = input.status
  if (input.qrImage   !== undefined) patch.qr_image  = input.qrImage
  if (input.reference !== undefined) patch.reference = input.reference
  if (input.notes     !== undefined) patch.notes     = input.notes

  const { data, error } = await sb
    .from('trip_entry_docs')
    .upsert(patch, { onConflict: 'trip_id,system' })
    .select('id, trip_id, system, status, qr_image, reference, notes')
    .single()
  if (error) throw error

  revalidatePath(`/trips/${input.tripId}`)
  return data as EntryDoc
}

export async function deleteEntryDoc(tripId: string, system: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_entry_docs')
    .delete()
    .eq('trip_id', tripId)
    .eq('system', system)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}
