'use server'
import { createClient } from '@/lib/supabase/server'

// Adjuntos de reservas — ver supabase/migrations/025_trip_attachments.sql.
// El archivo se sube desde el navegador directo a Storage (RLS por viaje);
// aquí solo se registran los metadatos y se firman URLs de lectura.

const BUCKET = 'trip-docs'
const SIGNED_URL_TTL = 60 * 60 // 1h — la lista se refirma en cada carga

export type AttachmentParent = 'flight' | 'accommodation' | 'place' | 'trip' | 'booking'
/** Ronda R (R3) — para agrupar "Vuelos / Trenes / Hoteles / Otros" en la
 *  sección Documentos, ver migración 038. */
export type DocType = 'flight' | 'train' | 'hotel' | 'other'

export type TripAttachment = {
  id: string
  parent_type: AttachmentParent
  parent_id: string | null
  file_path: string
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  created_at: string
  /** Ronda R (R3) — día opcional vinculado (migración 038), y su número de
   *  día (join con trip_days) ya resuelto para no obligar al llamador a
   *  cruzar tablas él mismo. */
  trip_day_id: string | null
  day_number: number | null
  /** null en filas de antes de la 038 — ver inferDocType (DocumentsSection.tsx)
   *  para el fallback. No puede vivir aquí: 'use server' solo admite exportar
   *  Server Actions async, y es una función pura síncrona (mismo motivo que
   *  ratingLabel en Ronda Q — ver placeReviews.ts). */
  doc_type: DocType | null
  /** URL firmada de lectura (caduca); null si no se pudo firmar. */
  url: string | null
  /** Ronda S3 — epoch ms en que `url` caduca (null si url es null). Permite
   *  refirmar bajo demanda (signAttachmentUrl) en vez de esperar a que el
   *  usuario tope con el enlace muerto ("Enlace caducado — recarga la página"). */
  url_expires_at: number | null
}

const BASE_COLS = 'id, parent_type, parent_id, file_path, file_name, mime_type, size_bytes, created_at, trip_day_id, doc_type'

export async function listTripAttachments(
  tripId: string, parentType: AttachmentParent, parentId: string,
): Promise<{ available: boolean; attachments: TripAttachment[] }> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_attachments')
    .select(BASE_COLS)
    .eq('trip_id', tripId)
    .eq('parent_type', parentType)
    .eq('parent_id', parentId)
    .order('created_at')
  if (error) return { available: false, attachments: [] } // pre-migración

  const rows = (data ?? []) as Omit<TripAttachment, 'url' | 'day_number' | 'url_expires_at'>[]
  if (rows.length === 0) return { available: true, attachments: [] }

  // Ronda S3 — sin llamadores: AttachmentList (adjuntos por tarjeta) ya no
  // fetchea por su cuenta, lee de la lista compartida de TripDetailView
  // (poblada por listAllTripAttachments, una sola llamada por carga de
  // página). Se deja exportada por si hiciera falta en el futuro, pero sin
  // gastar una llamada a Storage para firmar URLs que nadie usa.
  return {
    available: true,
    attachments: rows.map(r => ({ ...r, day_number: null, url: null, url_expires_at: null })),
  }
}

/** Ronda R (R3) — TODOS los adjuntos del viaje, para la sección Documentos
 *  agrupada (a diferencia de listTripAttachments, que es por-reserva). Trae
 *  el número de día ya resuelto (join a trip_days) para el subtítulo
 *  "vinculado al Día N" sin que el llamador tenga que cruzar tablas. */
export async function listAllTripAttachments(
  tripId: string,
): Promise<{ available: boolean; attachments: TripAttachment[] }> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_attachments')
    .select(`${BASE_COLS}, trip_days(day_number)`)
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false })
  if (error) return { available: false, attachments: [] } // pre-migración (025 o 038)

  const rows = (data ?? []) as Array<Omit<TripAttachment, 'url' | 'day_number' | 'url_expires_at'> & { trip_days: { day_number: number } | null }>
  if (rows.length === 0) return { available: true, attachments: [] }

  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(rows.map(r => r.file_path), SIGNED_URL_TTL)
  const urlByPath = new Map((signed ?? []).map(s => [s.path, s.signedUrl]))
  const expiresAt = Date.now() + SIGNED_URL_TTL * 1000

  return {
    available: true,
    attachments: rows.map(({ trip_days, ...r }) => {
      const url = urlByPath.get(r.file_path) ?? null
      return { ...r, day_number: trip_days?.day_number ?? null, url, url_expires_at: url ? expiresAt : null }
    }),
  }
}

/** Registra los metadatos tras subir el archivo a Storage desde el cliente. */
export async function registerTripAttachment(input: {
  tripId: string
  parentType: AttachmentParent
  /** null = documento general del viaje, sin reserva concreta detrás (solo
   *  el flujo de subida general de Documentos manda null). */
  parentId: string | null
  filePath: string
  fileName: string
  mimeType: string | null
  sizeBytes: number | null
  /** Ronda R (R3) — solo lo usa el flujo de subida general de la sección
   *  Documentos; AttachmentList (por-reserva) no los manda. */
  dayId?: string | null
  docType?: DocType | null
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
      trip_day_id: input.dayId ?? null,
      doc_type:    input.docType ?? null,
    })
    .select(BASE_COLS)
    .single()
  if (error) return null

  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(data.file_path, SIGNED_URL_TTL)
  const url = signed?.signedUrl ?? null
  return {
    ...(data as Omit<TripAttachment, 'url' | 'day_number' | 'url_expires_at'>),
    day_number: null, url, url_expires_at: url ? Date.now() + SIGNED_URL_TTL * 1000 : null,
  }
}

/** Ronda S3 — refirma UNA ruta bajo demanda (al abrir un adjunto con URL
 *  caducada o nunca firmada), en vez del antiguo "Enlace caducado — recarga
 *  la página". listAllTripAttachments sigue firmando en bloque al cargar la
 *  página (una sola llamada a Storage) — esto solo cubre sesiones largas
 *  donde esa tanda ya venció. */
export async function signAttachmentUrl(
  tripId: string, attachmentId: string,
): Promise<{ url: string | null; expiresAt: number | null }> {
  const supabase = await createClient()
  const { data: row } = await (supabase as any)
    .from('trip_attachments')
    .select('file_path')
    .eq('id', attachmentId)
    .eq('trip_id', tripId)
    .maybeSingle()
  if (!row) return { url: null, expiresAt: null }

  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(row.file_path, SIGNED_URL_TTL)
  if (!signed?.signedUrl) return { url: null, expiresAt: null }
  return { url: signed.signedUrl, expiresAt: Date.now() + SIGNED_URL_TTL * 1000 }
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
