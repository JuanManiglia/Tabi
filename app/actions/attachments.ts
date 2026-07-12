'use server'
import { createClient } from '@/lib/supabase/server'

// Adjuntos de reservas — ver supabase/migrations/025_trip_attachments.sql.
// El archivo se sube desde el navegador directo a Storage (RLS por viaje);
// aquí solo se registran los metadatos y se firman URLs de lectura.

const BUCKET = 'trip-docs'
const SIGNED_URL_TTL = 60 * 60 // 1h — la lista se refirma en cada carga

export type AttachmentParent = 'flight' | 'accommodation' | 'place' | 'trip' | 'booking'

export type TripAttachment = {
  id: string
  parent_type: AttachmentParent
  parent_id: string | null
  file_path: string
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  created_at: string
  /** URL firmada de lectura (caduca); null si no se pudo firmar. */
  url: string | null
}

export async function listTripAttachments(
  tripId: string, parentType: AttachmentParent, parentId: string,
): Promise<{ available: boolean; attachments: TripAttachment[] }> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_attachments')
    .select('id, parent_type, parent_id, file_path, file_name, mime_type, size_bytes, created_at')
    .eq('trip_id', tripId)
    .eq('parent_type', parentType)
    .eq('parent_id', parentId)
    .order('created_at')
  if (error) return { available: false, attachments: [] } // pre-migración

  const rows = (data ?? []) as Omit<TripAttachment, 'url'>[]
  if (rows.length === 0) return { available: true, attachments: [] }

  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(rows.map(r => r.file_path), SIGNED_URL_TTL)
  const urlByPath = new Map((signed ?? []).map(s => [s.path, s.signedUrl]))

  return {
    available: true,
    attachments: rows.map(r => ({ ...r, url: urlByPath.get(r.file_path) ?? null })),
  }
}

/** Registra los metadatos tras subir el archivo a Storage desde el cliente. */
export async function registerTripAttachment(input: {
  tripId: string
  parentType: AttachmentParent
  parentId: string
  filePath: string
  fileName: string
  mimeType: string | null
  sizeBytes: number | null
}): Promise<TripAttachment | null> {
  // La ruta DEBE vivir bajo el viaje: es lo que ata Storage-RLS y metadatos.
  if (!input.filePath.startsWith(`${input.tripId}/`)) return null

  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_attachments')
    .insert({
      trip_id:     input.tripId,
      parent_type: input.parentType,
      parent_id:   input.parentId,
      file_path:   input.filePath,
      file_name:   input.fileName,
      mime_type:   input.mimeType,
      size_bytes:  input.sizeBytes,
    })
    .select('id, parent_type, parent_id, file_path, file_name, mime_type, size_bytes, created_at')
    .single()
  if (error) return null

  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(data.file_path, SIGNED_URL_TTL)
  return { ...(data as Omit<TripAttachment, 'url'>), url: signed?.signedUrl ?? null }
}

export async function deleteTripAttachment(attachmentId: string, tripId: string): Promise<boolean> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: row } = await sb
    .from('trip_attachments')
    .select('file_path')
    .eq('id', attachmentId)
    .eq('trip_id', tripId)
    .maybeSingle()
  if (!row) return false

  // Primero el archivo (best-effort), después los metadatos.
  await supabase.storage.from(BUCKET).remove([row.file_path]).catch(() => {})
  const { error } = await sb
    .from('trip_attachments')
    .delete()
    .eq('id', attachmentId)
    .eq('trip_id', tripId)
  return !error
}
