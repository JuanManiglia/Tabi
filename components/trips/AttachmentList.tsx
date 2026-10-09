'use client'
import { useRef, useState } from 'react'
import { FileText, Image as ImageIcon, Loader2, Paperclip, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import {
  registerTripAttachment, deleteTripAttachment, signAttachmentUrl,
  type AttachmentParent, type TripAttachment,
} from '@/app/actions/attachments'
import { track } from '@/lib/analytics'

// Ronda S3 — adjuntos de una reserva (billete, PDF de entrada, confirmación).
// Antes esta lista fetcheaba sus propios datos (listTripAttachments): una
// llamada por TARJETA montada (N+1 — Diagnóstico de la ronda). Ahora recibe
// su porción ya filtrada de la lista compartida de TripDetailView (D17) y dos
// callbacks para mutarla; solo sigue haciendo red para subir/borrar el
// archivo en sí y para refirmar una URL caducada (signAttachmentUrl).

const BUCKET   = 'trip-docs'
const MAX_MB   = 10
const ACCEPT   = 'application/pdf,image/*'

const fmtSize = (bytes: number | null) => {
  if (bytes == null) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function AttachmentList({ tripId, parentType, parentId, attachments, available, onUploaded, onDeleted }: {
  tripId: string
  parentType: AttachmentParent
  parentId: string
  /** Ya filtrados por parent_type+parent_id por el llamador (la tarjeta),
   *  desde la lista compartida de TripDetailView — esta lista ya no fetchea. */
  attachments: TripAttachment[]
  /** false si la migración 025/038 no está aplicada (viene de
   *  listAllTripAttachments en la página) — oculta todo, igual que antes. */
  available: boolean
  /** Añade o reemplaza (upsert) un adjunto en la lista compartida: alta
   *  nueva, revert de un borrado fallido, o parche de url/url_expires_at tras
   *  refirmar bajo demanda. */
  onUploaded: (att: TripAttachment) => void
  onDeleted: (id: string) => void
}) {
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const onFile = async (file: File) => {
    if (file.size > MAX_MB * 1024 * 1024) {
      toast.error(`El archivo supera los ${MAX_MB} MB`)
      return
    }
    setUploading(true)
    const sb  = createClient()
    const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf'
    const path = `${tripId}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`
    try {
      const { error: upErr } = await sb.storage.from(BUCKET).upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || 'application/octet-stream',
      })
      if (upErr) throw upErr

      const row = await registerTripAttachment({
        tripId, parentType, parentId,
        filePath:  path,
        fileName:  file.name,
        mimeType:  file.type || null,
        sizeBytes: file.size,
      })
      if (!row) {
        // metadatos fallaron → no dejes el archivo huérfano
        await sb.storage.from(BUCKET).remove([path]).catch(() => {})
        throw new Error('register-failed')
      }
      onUploaded(row)
      track('attachment_uploaded', { parent: parentType, mime: file.type || 'unknown' })
      toast.success('Adjunto guardado')
    } catch {
      toast.error('No se pudo adjuntar. ¿Está aplicada la migración 025?')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const remove = async (att: TripAttachment) => {
    onDeleted(att.id)
    const ok = await deleteTripAttachment(att.id, tripId)
    if (!ok) {
      onUploaded(att) // revert — vuelve a entrar en la lista compartida
      toast.error('No se pudo eliminar')
    }
  }

  // URLs firmadas bajo demanda (Ronda S3) — si ya caducó o nunca se firmó,
  // refirma UNA ruta y abre con la nueva, patcheando la lista compartida para
  // que la próxima apertura no tenga que refirmar otra vez. Sustituye al
  // antiguo "Enlace caducado — recarga la página".
  const openAttachment = async (e: React.MouseEvent, att: TripAttachment) => {
    e.preventDefault()
    let url = att.url
    const expired = att.url_expires_at != null && att.url_expires_at <= Date.now()
    if (!url || expired) {
      const r = await signAttachmentUrl(tripId, att.id)
      url = r.url
      if (url) onUploaded({ ...att, url, url_expires_at: r.expiresAt })
    }
    if (!url) { toast.error('No se pudo abrir el adjunto'); return }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (!available) return null // pre-migración: la reserva se ve igual que antes

  return (
    <div className="mt-2 space-y-1">
      {attachments.map(att => {
        const isImage = att.mime_type?.startsWith('image/')
        const Icon = isImage ? ImageIcon : FileText
        return (
          <div key={att.id} className="flex items-center gap-2 group/att">
            <a
              href={att.url ?? '#'}
              onClick={e => openAttachment(e, att)}
              className="flex items-center gap-1.5 min-w-0 text-[11.5px] font-medium text-ink-muted hover:text-brand-400 transition-colors"
            >
              <Icon size={12} className="flex-shrink-0 text-ink-faint" />
              <span className="truncate underline-offset-2 hover:underline">{att.file_name}</span>
              {att.size_bytes != null && (
                <span className="text-[10px] text-ink-faint flex-shrink-0">{fmtSize(att.size_bytes)}</span>
              )}
            </a>
            <button
              onClick={() => remove(att)}
              title="Eliminar adjunto"
              className="p-1 rounded text-ink-faint/40 hover:text-red-500 transition-colors opacity-0 group-hover/att:opacity-100 focus:opacity-100 flex-shrink-0"
            >
              <Trash2 size={11} />
            </button>
          </div>
        )
      })}

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f) }}
      />
      <button
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-faint hover:text-brand-400 transition-colors disabled:opacity-50"
      >
        {uploading ? <Loader2 size={11} className="animate-spin" /> : <Paperclip size={11} />}
        {uploading ? 'Subiendo…' : attachments.length > 0 ? 'Adjuntar otro' : 'Adjuntar billete o PDF'}
      </button>
    </div>
  )
}
