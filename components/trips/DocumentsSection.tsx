'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { FileText, Plane, TrainFront, BedDouble, Plus, X, Trash2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { createClient } from '@/lib/supabase/client'
import {
  listAllTripAttachments, registerTripAttachment, deleteTripAttachment, signAttachmentUrl,
  type AttachmentParent, type TripAttachment, type DocType,
} from '@/app/actions/attachments'
import { PhotoLightbox } from '@/components/map/PhotoLightbox'
import { type DayWithPlaces } from '@/lib/trips/places'
import { track } from '@/lib/analytics'

// Ronda R (R3) — vista AGREGADA de todos los adjuntos del viaje, agrupados
// por tipo. La subida/listado/borrado por-reserva (AttachmentList, dentro de
// cada tarjeta de vuelo/alojamiento/reserva) sigue tal cual — esto es una
// vista NUEVA sobre los mismos datos (tabla/bucket de 025, extendidos en 038
// con trip_day_id + doc_type), no un sistema aparte.
//
// Ronda S3 — esta sección ya no fetchea al montar (D17): `attachments`/
// `attachmentsAvailable` llegan precargados por props desde TripDetailView
// (la página los trae en su Promise.all). El único fetch que queda es el
// refresco silencioso de abajo (stale-while-revalidate), gateado por `online`.

const BUCKET = 'trip-docs'
const MAX_MB = 10
const ACCEPT = 'application/pdf,image/*'

const GROUPS: Array<{ type: DocType; label: string; icon: React.ElementType }> = [
  { type: 'flight', label: 'Vuelos',  icon: Plane },
  { type: 'train',  label: 'Trenes',  icon: TrainFront },
  { type: 'hotel',  label: 'Hoteles', icon: BedDouble },
  { type: 'other',  label: 'Otros',   icon: FileText },
]

/** Fallback para filas sin doc_type explícito (pre-038): parent_type describe
 *  qué ENTIDAD es dueña del archivo, no qué tipo de documento es, pero es la
 *  mejor pista disponible sin tocar cada fila vieja a mano. No puede vivir
 *  en attachments.ts: 'use server' solo admite exportar Server Actions
 *  async (mismo motivo que ratingLabel en Ronda Q). */
function inferDocType(parentType: AttachmentParent, docType: DocType | null): DocType {
  if (docType) return docType
  if (parentType === 'flight') return 'flight'
  if (parentType === 'accommodation') return 'hotel'
  return 'other'
}

const fmtSize = (bytes: number | null) => {
  if (bytes == null) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const mimeLabel = (mime: string | null) => {
  if (!mime) return 'Archivo'
  if (mime === 'application/pdf') return 'PDF'
  if (mime.startsWith('image/')) return 'Imagen'
  return 'Archivo'
}

interface Props {
  tripId: string
  itinerary: DayWithPlaces[]
  canEdit: boolean
  /** Ronda S3 — fuente única en TripDetailView (D17), precargada en la
   *  página: esta sección ya no fetchea al montar. */
  attachments: TripAttachment[]
  attachmentsAvailable: boolean
  /** Señal online/offline única de TripDetailView — gatea el refresco en
   *  segundo plano de abajo y distingue "sin conexión" de "migración
   *  pendiente" en el aviso degradado. */
  online: boolean
  /** Añade/reemplaza (upsert) un adjunto en la lista compartida: alta nueva,
   *  revert de un borrado fallido, o parche de url/url_expires_at al refirmar. */
  onAttachmentUploaded: (att: TripAttachment) => void
  onAttachmentDeleted: (id: string) => void
  /** Refresco silencioso al abrir la sección (stale-while-revalidate):
   *  reemplaza TODA la lista compartida cuando llega. */
  onAttachmentsRefreshed: (res: { available: boolean; attachments: TripAttachment[] }) => void
}

export function DocumentsSection({
  tripId, itinerary, canEdit, attachments, attachmentsAvailable, online,
  onAttachmentUploaded, onAttachmentDeleted, onAttachmentsRefreshed,
}: Props) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

  // Ronda S3 — se pinta al instante lo que ya trae la página; si hay red, se
  // relanza listAllTripAttachments SIN estado de carga y, al llegar, sustituye
  // la lista compartida (stale-while-revalidate). Gateado por `online` para
  // no disparar nada sin red (y para que el debug harness de props-only no
  // dispare una POST real al montar).
  useEffect(() => {
    if (!online) return
    listAllTripAttachments(tripId).then(onAttachmentsRefreshed).catch(() => {})
  }, [tripId, online, onAttachmentsRefreshed])

  const handleDelete = async (att: TripAttachment) => {
    onAttachmentDeleted(att.id)
    const ok = await deleteTripAttachment(att.id, tripId)
    if (!ok) { onAttachmentUploaded(att); toast.error('No se pudo eliminar') }
  }

  // URLs firmadas bajo demanda (Ronda S3) — sustituye al antiguo "Enlace
  // caducado — recarga la página": si ya venció o nunca se firmó, refirma UNA
  // ruta y abre con la nueva, patcheando la lista compartida.
  const openAttachment = async (att: TripAttachment) => {
    let url = att.url
    const expired = att.url_expires_at != null && att.url_expires_at <= Date.now()
    if (!url || expired) {
      const r = await signAttachmentUrl(tripId, att.id)
      url = r.url
      if (url) onAttachmentUploaded({ ...att, url, url_expires_at: r.expiresAt })
    }
    if (!url) { toast.error('No se pudo abrir el documento'); return }
    if (att.mime_type?.startsWith('image/')) { setLightboxUrl(url); return }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (!attachmentsAvailable) {
    // Sin conexión y sin precarga previa, O la migración 025/038 no está
    // aplicada — mismo aviso honesto que el resto de secciones degradadas.
    return (
      <div className="max-w-xl">
        <div className="flex flex-col items-center text-center py-12">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <FileText size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">
            {online ? 'Documentos no disponible' : 'Sin conexión'}
          </p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            {online
              ? 'Esta función necesita una migración pendiente en la base de datos.'
              : 'Abre Documentos una vez con internet para poder verlo sin red.'}
          </p>
        </div>
      </div>
    )
  }

  const grouped = GROUPS.map(g => ({
    ...g,
    items: attachments.filter(a => inferDocType(a.parent_type, a.doc_type) === g.type),
  })).filter(g => g.items.length > 0)

  return (
    <div className="max-w-xl space-y-5">
      {grouped.length === 0 ? (
        <div className="flex flex-col items-center text-center py-12">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <FileText size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">Sin documentos</p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            Guarda billetes, PDFs de entradas o confirmaciones — se abren igual con o sin conexión.
          </p>
          {canEdit && (
            <Button className="mt-4" size="md" onClick={() => setSheetOpen(true)} leadingIcon={<Plus size={15} />}>
              Añadir documento
            </Button>
          )}
        </div>
      ) : (
        <>
          {grouped.map(g => (
            <div key={g.type}>
              <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint mb-2">{g.label}</p>
              <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card divide-y divide-ink/[0.06]">
                {g.items.map(att => (
                  <div key={att.id} className="flex items-center gap-3 px-4 py-3 group/doc">
                    <button
                      onClick={() => openAttachment(att)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <div className="flex-shrink-0 w-9 h-9 rounded-xl bg-surface-subtle flex items-center justify-center">
                        <g.icon size={16} className="text-ink-muted" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-ink truncate">{att.file_name}</p>
                        <p className="text-[11.5px] text-ink-faint truncate">
                          {mimeLabel(att.mime_type)}
                          {att.day_number != null && ` · vinculado al Día ${att.day_number}`}
                          {att.size_bytes != null && ` · ${fmtSize(att.size_bytes)}`}
                        </p>
                      </div>
                    </button>
                    {canEdit && (
                      <button
                        onClick={() => handleDelete(att)}
                        title="Eliminar documento"
                        className="p-1.5 rounded text-ink-faint/40 hover:text-red-500 transition-colors opacity-0 group-hover/doc:opacity-100 focus:opacity-100 flex-shrink-0"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {canEdit && (
            <Button variant="secondary" size="md" onClick={() => setSheetOpen(true)} leadingIcon={<Plus size={15} />}>
              Añadir documento
            </Button>
          )}
        </>
      )}

      {sheetOpen && (
        <UploadSheet
          tripId={tripId}
          itinerary={itinerary}
          onClose={() => setSheetOpen(false)}
          onUploaded={att => { onAttachmentUploaded(att); setSheetOpen(false) }}
        />
      )}

      {lightboxUrl && (
        <PhotoLightbox photos={[lightboxUrl]} index={0} onIndexChange={() => {}} onClose={() => setLightboxUrl(null)} />
      )}
    </div>
  )
}

function UploadSheet({ tripId, itinerary, onClose, onUploaded }: {
  tripId: string
  itinerary: DayWithPlaces[]
  onClose: () => void
  onUploaded: (att: TripAttachment) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [docType, setDocType] = useState<DocType>('other')
  const [dayId, setDayId] = useState<string>('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const pickFile = (f: File) => {
    if (f.size > MAX_MB * 1024 * 1024) { toast.error(`El archivo supera los ${MAX_MB} MB`); return }
    setFile(f)
    if (!name) setName(f.name.replace(/\.[^.]+$/, ''))
  }

  const submit = async () => {
    if (!file) { toast.error('Elige un archivo primero'); return }
    setUploading(true)
    const sb = createClient()
    const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf'
    const path = `${tripId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
    try {
      const { error: upErr } = await sb.storage.from(BUCKET).upload(path, file, {
        cacheControl: '3600', upsert: false, contentType: file.type || 'application/octet-stream',
      })
      if (upErr) throw upErr

      const row = await registerTripAttachment({
        tripId, parentType: 'trip', parentId: null,
        filePath: path,
        fileName: name.trim() || file.name,
        mimeType: file.type || null,
        sizeBytes: file.size,
        docType,
        dayId: dayId || null,
      })
      if (!row) {
        await sb.storage.from(BUCKET).remove([path]).catch(() => {})
        throw new Error('register-failed')
      }
      track('document_uploaded', { doc_type: docType, mime: file.type || 'unknown' })
      toast.success('Documento guardado')
      // Ronda R (R3) — "cachea al subir": un GET real a la URL firmada ceba
      // la caché del service worker (tabi-docs) sin esperar a que alguien lo
      // abra — best-effort, si falla no bloquea nada (el visionado real
      // también cachea, ver sw.js).
      if (row.url) fetch(row.url).catch(() => {})
      onUploaded(row)
    } catch {
      toast.error('No se pudo subir. ¿Está aplicada la migración 038?')
    } finally {
      setUploading(false)
    }
  }

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-ink/40"
        onClick={onClose}
      />
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
        className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-xl mx-auto max-h-[90vh] flex flex-col"
      >
        <div className="flex-shrink-0 px-5 pt-3 pb-4 border-b border-ink/[0.06]">
          <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
          <div className="flex items-center justify-between">
            <p className="font-semibold text-ink">Añadir documento</p>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <input ref={fileRef} type="file" accept={ACCEPT} className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) pickFile(f) }} />
          <button
            onClick={() => fileRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-ink/[0.12] text-ink-muted text-sm font-medium hover:border-brand-400/40 hover:text-brand-500 transition-colors"
          >
            <Plus size={16} />
            {file ? file.name : 'Elegir PDF o imagen'}
          </button>

          <div>
            <label className="text-[11px] font-semibold text-ink-faint uppercase tracking-wide">Nombre</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Billete MAD→NRT"
              className="mt-1 w-full px-3 py-2 rounded-xl border border-ink/[0.10] bg-surface text-sm text-ink outline-none focus:border-brand-400/50"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-ink-faint uppercase tracking-wide">Tipo</label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {GROUPS.map(g => (
                <button
                  key={g.type}
                  onClick={() => setDocType(g.type)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12.5px] font-semibold transition-colors',
                    docType === g.type ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted',
                  )}
                >
                  <g.icon size={13} /> {g.label.replace(/s$/, '')}
                </button>
              ))}
            </div>
          </div>

          {itinerary.length > 0 && (
            <div>
              <label className="text-[11px] font-semibold text-ink-faint uppercase tracking-wide">Vincular a un día (opcional)</label>
              <select
                value={dayId}
                onChange={e => setDayId(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-ink/[0.10] bg-surface text-sm text-ink outline-none focus:border-brand-400/50"
              >
                <option value="">Sin vincular</option>
                {itinerary.map(d => (
                  <option key={d.id} value={d.id}>Día {d.day_number}{d.date ? ` — ${d.date}` : ''}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex-shrink-0 px-5 py-4 border-t border-ink/[0.06]">
          <Button className="w-full" size="lg" onClick={submit} disabled={uploading || !file} leadingIcon={uploading ? <Loader2 size={16} className="animate-spin" /> : undefined}>
            {uploading ? 'Subiendo…' : 'Guardar documento'}
          </Button>
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  )
}
