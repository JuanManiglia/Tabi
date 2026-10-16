'use client'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BedDouble, Plus, X, Trash2, Loader2, Sparkles, MapPin, PencilLine, Check } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { type Accommodation } from '@/lib/trips/accommodations'
import { createAccommodation, updateAccommodation, deleteAccommodation, type AccommodationInput } from '@/app/actions/accommodations'
import { parseAccommodationEmail, searchHotelSuggestions, type HotelSuggestion } from '@/app/actions/ai'
import { type TripAttachment } from '@/app/actions/attachments'
import { SplitModeSelector } from './SplitModeSelector'
import { CostEditor } from './CostEditor'
import { useCurrency, CURRENCIES } from '@/lib/context/CurrencyContext'
import { useAmountConversion } from '@/lib/hooks/useAmountConversion'
import { type AmountOriginal, savedOriginalOf, originalForWrite } from '@/lib/currency/convert'
import { readPreferredCurrency, writePreferredCurrency } from '@/lib/currency/preferred'
import { AmountInput } from './AmountInput'
import { normalizeSplitMemberIds } from './SplitMembersPicker'
import { type BudgetMember, type SplitMode, costLabelFor, splitModeOf } from '@/lib/trips/budget'

interface Props {
  tripId: string
  stays: Accommodation[]
  setStays: React.Dispatch<React.SetStateAction<Accommodation[]>>
  /** 1 + colaboradores aceptados — prefill del reparto al marcar "Gasto compartido". */
  tripPeopleCount: number
  /** Ronda I — false para un colaborador 'viewer': sin alta, sin borrado, coste de solo lectura. */
  canEdit: boolean
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" y quién mira (default al crear un gasto nuevo). */
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  /** Ronda S3 — lista compartida de adjuntos de TripDetailView (D17); cada
   *  tarjeta filtra la suya antes de pasarla a AttachmentList, que ya no
   *  fetchea por su cuenta (N+1 antes). */
  attachments: TripAttachment[]
  attachmentsAvailable: boolean
  onAttachmentUploaded: (att: TripAttachment) => void
  onAttachmentDeleted: (id: string) => void
}

const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })

const nights = (a: Accommodation) => {
  const ms = new Date(a.check_out_date).getTime() - new Date(a.check_in_date).getTime()
  return Math.round(ms / 86_400_000)
}

/** Orden de la lista: por fecha de entrada. */
const sortStays = (list: Accommodation[]) => [...list].sort((a, b) => a.check_in_date.localeCompare(b.check_in_date))

export function StaysSection({ tripId, stays, setStays, tripPeopleCount, canEdit, ownerId, members, viewerId, attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted }: Props) {
  const [sheetOpen, setSheet] = useState(false)
  // Ronda S5 — editor completo: la MISMA hoja de alta con `initial`. `editing`
  // se conserva al cerrar (animación de salida) y `editNonce` fuerza una hoja
  // nueva en cada apertura, sembrada desde la fila actual.
  const [editing, setEditing] = useState<Accommodation | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editNonce, setEditNonce] = useState(0)
  const tripCurrency = useCurrency()

  const handleCreated = (stay: Accommodation) => {
    setStays(prev => sortStays([...prev, stay]))
    setSheet(false)
  }

  const openEditor = (stay: Accommodation) => {
    setEditing(stay)
    setEditNonce(n => n + 1)
    setEditOpen(true)
  }

  // Ronda S5 — guardar el editor completo: optimista en la lista compartida
  // (D18, reordena por fecha de entrada) con revert si la acción devuelve error.
  const handleEdit = async (stayId: string, input: AccommodationInput) => {
    const prev = stays.find(s => s.id === stayId)
    if (!prev) return
    const { tripId: _t, original, ...fields } = input
    void _t
    const mode = input.splitMode ?? splitModeOf(prev)
    const next: Accommodation = {
      ...prev,
      name: input.name,
      address: input.address ?? null,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      check_in_date: input.checkInDate,
      check_out_date: input.checkOutDate,
      check_in_time: input.checkInTime ?? null,
      check_out_time: input.checkOutTime ?? null,
      confirmation_no: input.confirmationNo ?? null,
      cost: input.cost ?? null,
      is_shared: mode !== 'personal',
      split_count: input.splitCount ?? prev.split_count,
      split_mode: mode,
      split_member_ids: input.splitMemberIds ?? undefined,
      ...(original !== undefined && { amount_original: original?.amount ?? null, currency_original: original?.currency ?? null }),
    }
    setStays(list => sortStays(list.map(s => s.id === stayId ? next : s)))
    try {
      const res = await updateAccommodation(stayId, tripId, { ...fields, original })
      if (!res.ok) throw new Error(res.error)
      toast.success('Alojamiento actualizado')
    } catch (err) {
      setStays(list => sortStays(list.map(s => s.id === stayId ? prev : s)))
      toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar el alojamiento')
    }
  }

  const handleDelete = async (id: string) => {
    setStays(prev => prev.filter(s => s.id !== id))
    try {
      await deleteAccommodation(id, tripId)
      toast.success('Alojamiento eliminado')
    } catch {
      toast.error('No se pudo eliminar')
    }
  }

  // Edición de coste/reparto desde la tarjeta (Ronda H) — optimista con
  // revert si falla; el mensaje de error ya viene legible (Bug D).
  const handleCostChange = async (stayId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => {
    const prev = stays.find(s => s.id === stayId) ?? null
    setStays(list => list.map(s => s.id === stayId ? { ...s, cost, is_shared: isShared, split_count: splitCount, paid_by: paidBy, split_member_ids: splitMemberIds, split_mode: splitMode, amount_original: original?.amount ?? null, currency_original: original?.currency ?? null } : s))
    try {
      const res = await updateAccommodation(stayId, tripId, { cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original: originalForWrite(original, prev != null && savedOriginalOf(prev, tripCurrency) != null) })
      // Ronda S4 — la acción DEVUELVE el error (en producción lanzar lo sanitiza).
      if (!res.ok) throw new Error(res.error)
    } catch (err) {
      if (prev) setStays(list => list.map(s => s.id === stayId ? prev : s))
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar')
    }
  }

  return (
    <div className="max-w-xl space-y-3">
      {/* List */}
      {stays.length === 0 ? (
        <div className="flex flex-col items-center text-center py-12">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <BedDouble size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">Sin alojamientos</p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            Añade hoteles, Airbnbs o cualquier alojamiento. Aparecerán en el itinerario de cada día.
          </p>
        </div>
      ) : (
        stays.map(stay => (
          <StayCard
            key={stay.id}
            stay={stay}
            tripPeopleCount={tripPeopleCount}
            onDelete={() => handleDelete(stay.id)}
            onEdit={() => openEditor(stay)}
            onCostChange={(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original) => handleCostChange(stay.id, cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original)}
            canEdit={canEdit}
            ownerId={ownerId}
            members={members}
            viewerId={viewerId}
            attachments={attachments}
            attachmentsAvailable={attachmentsAvailable}
            onAttachmentUploaded={onAttachmentUploaded}
            onAttachmentDeleted={onAttachmentDeleted}
          />
        ))
      )}

      {/* Add button */}
      {canEdit && (
        <button
          onClick={() => setSheet(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
        >
          <Plus size={16} />
          Añadir alojamiento
        </button>
      )}

      {/* Sheet */}
      {canEdit && (
        <AddStaySheet
          open={sheetOpen}
          tripId={tripId}
          tripPeopleCount={tripPeopleCount}
          members={members}
          viewerId={viewerId}
          onClose={() => setSheet(false)}
          onCreated={handleCreated}
        />
      )}

      {canEdit && editing && (
        <AddStaySheet
          key={`${editing.id}:${editNonce}`}
          open={editOpen}
          initial={editing}
          tripId={tripId}
          tripPeopleCount={tripPeopleCount}
          members={members}
          viewerId={viewerId}
          onClose={() => setEditOpen(false)}
          onCreated={handleCreated}
          onSaveEdit={input => handleEdit(editing.id, input)}
        />
      )}
    </div>
  )
}

// ─── Stay card ────────────────────────────────────────────────────────────────

function StayCard({ stay, tripPeopleCount, onDelete, onEdit, onCostChange, canEdit, ownerId, members, viewerId, attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted }: {
  stay: Accommodation
  tripPeopleCount: number
  onDelete: () => void
  onEdit: () => void
  onCostChange: (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => Promise<void>
  canEdit: boolean
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  attachments: TripAttachment[]
  attachmentsAvailable: boolean
  onAttachmentUploaded: (att: TripAttachment) => void
  onAttachmentDeleted: (id: string) => void
}) {
  const n = nights(stay)
  const [savingCost, setSavingCost] = useState(false)
  const handleCost = async (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => {
    setSavingCost(true)
    await onCostChange(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original)
    setSavingCost(false)
  }
  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0 mt-0.5">
            <BedDouble size={18} className="text-blue-600" />
          </div>
          <div className="min-w-0">
            {canEdit ? (
              <button type="button" onClick={onEdit} className="block max-w-full text-left font-semibold text-ink leading-tight truncate">{stay.name}</button>
            ) : (
              <p className="font-semibold text-ink leading-tight truncate">{stay.name}</p>
            )}
            {stay.address && <p className="text-xs text-ink-faint mt-0.5 truncate">{stay.address}</p>}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1.5">
              <p className="text-xs text-ink-muted">
                {fmtDate(stay.check_in_date)}
                {stay.check_in_time && <span className="text-ink-faint"> · {stay.check_in_time.slice(0,5)}</span>}
                {' → '}
                {fmtDate(stay.check_out_date)}
                {stay.check_out_time && <span className="text-ink-faint"> · {stay.check_out_time.slice(0,5)}</span>}
              </p>
              <span className="text-xs text-ink-faint">{n} {n === 1 ? 'noche' : 'noches'}</span>
            </div>
            {stay.confirmation_no && (
              <p className="text-[11px] text-ink-faint mt-1 font-mono">Conf: {stay.confirmation_no}</p>
            )}
            <div className="mt-1">
              <CostEditor
                cost={stay.cost}
                isShared={stay.is_shared}
                splitCount={stay.split_count}
                tripPeopleCount={tripPeopleCount}
                saving={savingCost}
                onSave={handleCost}
                tripId={stay.trip_id}
                amountOriginal={stay.amount_original}
                currencyOriginal={stay.currency_original}
                className="text-xs font-semibold text-ink"
                readOnly={!canEdit}
                paidBy={stay.paid_by}
                ownerId={ownerId}
                members={members}
                viewerId={viewerId}
                splitMemberIds={stay.split_member_ids}
                splitMode={stay.split_mode}
              />
            </div>
            <AttachmentList
              tripId={stay.trip_id} parentType="accommodation" parentId={stay.id}
              attachments={attachments.filter(a => a.parent_type === 'accommodation' && a.parent_id === stay.id)}
              available={attachmentsAvailable}
              onUploaded={onAttachmentUploaded}
              onDeleted={onAttachmentDeleted}
            />
          </div>
        </div>
        {canEdit && (
          <div className="flex items-center flex-shrink-0 -mt-1.5 -mr-1.5">
            <button
              onClick={onEdit}
              title="Editar"
              aria-label="Editar alojamiento"
              className="w-11 h-11 flex items-center justify-center rounded-lg text-ink-faint hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-[opacity,color] duration-150"
            >
              <PencilLine size={16} />
            </button>
            <button
              onClick={onDelete}
              className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 opacity-0 group-hover:opacity-100 transition-[opacity,color] duration-150"
              aria-label="Eliminar alojamiento"
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Add sheet ────────────────────────────────────────────────────────────────

const EMPTY_FORM = {
  name: '', address: '', checkInDate: '', checkOutDate: '',
  checkInTime: '', checkOutTime: '', confirmationNo: '', cost: '',
}

/** Fila guardada → estado del formulario (modo edición). El importe se muestra
 *  como se tecleó (original en su moneda) si lo hay; si no, el coste guardado. */
function stayToForm(a: Accommodation, tripCurrency: string): typeof EMPTY_FORM {
  const saved = savedOriginalOf(a, tripCurrency)
  const cost = saved ? saved.amount : a.cost
  return {
    name: a.name,
    address: a.address ?? '',
    checkInDate: a.check_in_date,
    checkOutDate: a.check_out_date,
    checkInTime: a.check_in_time?.slice(0, 5) ?? '',
    checkOutTime: a.check_out_time?.slice(0, 5) ?? '',
    confirmationNo: a.confirmation_no ?? '',
    cost: cost != null ? String(cost) : '',
  }
}

function AddStaySheet({ open, initial, onSaveEdit, tripId, tripPeopleCount, members, viewerId, onClose, onCreated }: {
  /** Ronda S5 — con `initial` la hoja es el editor completo de esa fila. */
  initial?: Accommodation
  onSaveEdit?: (input: AccommodationInput) => void
  open: boolean
  tripId: string
  tripPeopleCount: number
  members?: BudgetMember[]
  viewerId?: string | null
  onClose: () => void
  onCreated: (stay: Accommodation) => void
}) {
  const editing = initial != null
  const [mode,      setMode]     = useState<'manual' | 'email'>('manual')
  const [emailText, setEmail]    = useState('')
  const [parsing,   setParsing]  = useState(false)
  const tripCurrency = useCurrency()
  const [form,      setForm]     = useState(() => initial ? stayToForm(initial, tripCurrency) : EMPTY_FORM)
  // Al editar se conservan las coordenadas hasta que se cambie nombre o dirección.
  const [placeLat,  setPlaceLat] = useState<number | null>(initial?.lat ?? null)
  const [placeLng,  setPlaceLng] = useState<number | null>(initial?.lng ?? null)
  // Ronda S2 — hospedaje nace en 'group': se divide ÷N, no se multiplica
  // (a diferencia del transporte, que es un precio per cápita).
  const [splitMode, setSplitMode] = useState<SplitMode>(() => initial ? splitModeOf(initial) : 'group')
  const [splitCount, setSplitCount] = useState(() => initial ? Math.max(2, initial.split_count) : 2)
  const [splitMemberIds, setSplitMemberIds] = useState<string[] | null>(() => initial?.split_member_ids ?? null)
  const [saving,    setSaving]   = useState(false)
  const [mounted,   setMounted]  = useState(false)
  // Ronda S4 — moneda del importe (recordada por viaje; la del email si la trae)
  // y conversión a la del viaje, compartida con el resto de editores de coste.
  const savedOriginal = initial ? savedOriginalOf(initial, tripCurrency) : null
  const [costCurrency, setCostCurrency] = useState(savedOriginal?.currency ?? tripCurrency)
  // Al editar sin tocar importe ni moneda se conserva el coste guardado (sin
  // reconvertir al cambio de hoy).
  const savedAmount = useMemo(
    () => (initial && savedOriginal && initial.cost != null ? { cost: initial.cost, original: savedOriginal } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initial?.cost, savedOriginal?.amount, savedOriginal?.currency],
  )
  const conv = useAmountConversion(form.cost, costCurrency, tripCurrency, { enabled: open, saved: savedAmount })

  useEffect(() => { setMounted(true) }, [])
  useEffect(() => { if (open && !editing) setCostCurrency(readPreferredCurrency(tripId, tripCurrency)) }, [open, editing, tripId, tripCurrency])

  const setField = (k: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm(prev => ({ ...prev, [k]: e.target.value }))
    if (k === 'name' || k === 'address') { setPlaceLat(null); setPlaceLng(null) }
  }

  const handleParse = async () => {
    if (!emailText.trim()) return
    setParsing(true)
    try {
      const parsed = await parseAccommodationEmail(emailText)
      setForm({
        name:           parsed.name           ?? '',
        address:        parsed.address        ?? '',
        checkInDate:    parsed.check_in_date  ?? '',
        checkOutDate:   parsed.check_out_date ?? '',
        checkInTime:    parsed.check_in_time  ?? '',
        checkOutTime:   parsed.check_out_time ?? '',
        confirmationNo: parsed.confirmation_no ?? '',
        cost:           parsed.cost != null ? String(parsed.cost) : '',
      })
      const parsedCurrency = parsed.currency?.toUpperCase()
      if (parsedCurrency && CURRENCIES.includes(parsedCurrency)) setCostCurrency(parsedCurrency)
      setMode('manual')
      toast.success('Datos extraídos del email')
    } catch {
      toast.error('No se pudieron extraer los datos')
    } finally {
      setParsing(false)
    }
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.checkInDate || !form.checkOutDate) {
      toast.error('Nombre y fechas son obligatorios')
      return
    }
    setSaving(true)
    try {
      const input: AccommodationInput = {
        tripId,
        name:           form.name.trim(),
        address:        form.address.trim() || null,
        lat:            placeLat,
        lng:            placeLng,
        checkInDate:    form.checkInDate,
        checkOutDate:   form.checkOutDate,
        checkInTime:    form.checkInTime || null,
        checkOutTime:   form.checkOutTime || null,
        confirmationNo: form.confirmationNo.trim() || null,
        cost:           conv.cost,
        original:       editing ? originalForWrite(conv.original, savedOriginal != null) : conv.original,
        isShared:       splitMode !== 'personal',
        splitCount:     splitMode === 'personal' ? 1 : splitCount,
        splitMemberIds: splitMode !== 'personal' ? normalizeSplitMemberIds(splitMemberIds, members ?? []) : null,
        splitMode,
      }
      // Ronda S5 — editar: el padre actualiza la lista al instante y hace el
      // update (con revert si falla); la hoja se cierra sin esperar.
      if (editing && onSaveEdit) {
        onSaveEdit(input)
        if (conv.cost != null) writePreferredCurrency(tripId, costCurrency)
        onClose()
        return
      }
      const res = await createAccommodation(input)
      if (!res.ok) throw new Error(res.error)
      const stay = res.data
      onCreated(stay)
      if (conv.cost != null) writePreferredCurrency(tripId, costCurrency)
      setForm(EMPTY_FORM)
      setEmail('')
      setMode('manual')
      setPlaceLat(null)
      setPlaceLng(null)
      setSplitMode('group')
      setSplitCount(2)
      setSplitMemberIds(null)
      toast.success('Alojamiento añadido')
    } catch (err) {
      toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  const sheet = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-xl mx-auto max-h-[90vh] flex flex-col"
          >
            {/* Handle + header */}
            <div className="flex-shrink-0 px-5 pt-3 pb-4 border-b border-ink/[0.06]">
              <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between">
                <p className="font-semibold text-ink">{editing ? 'Editar alojamiento' : 'Añadir alojamiento'}</p>
                <button onClick={onClose} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint">
                  <X size={18} />
                </button>
              </div>

              {/* Mode toggle (no al editar: un email no se edita) */}
              {!editing && (
              <div className="flex gap-2 mt-3">
                {([['manual', 'Manual'], ['email', 'Pegar email']] as const).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all',
                      mode === m ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted'
                    )}
                  >
                    {m === 'email' && <Sparkles size={11} />}
                    {label}
                  </button>
                ))}
              </div>
              )}
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {mode === 'email' ? (
                <>
                  <textarea
                    value={emailText}
                    onChange={e => setEmail(e.target.value)}
                    rows={8}
                    placeholder="Pega aquí el texto del email de confirmación del hotel (Booking.com, Airbnb, hotel directo…)"
                    className="w-full text-sm text-ink bg-surface-subtle border border-ink/[0.08] rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                  />
                  <button
                    onClick={handleParse}
                    disabled={!emailText.trim() || parsing}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 disabled:opacity-60 transition-colors"
                  >
                    {parsing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                    {parsing ? 'Extrayendo datos…' : 'Extraer con IA'}
                  </button>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <span className="text-xs font-medium text-ink-muted">Nombre del alojamiento *</span>
                    <HotelNameInput
                      value={form.name}
                      onChange={v => { setForm(prev => ({ ...prev, name: v })); setPlaceLat(null); setPlaceLng(null) }}
                      onSelect={s => {
                        setForm(prev => ({ ...prev, name: s.name, address: s.address }))
                        setPlaceLat(s.lat)
                        setPlaceLng(s.lng)
                      }}
                    />
                  </div>
                  <Field label="Dirección">
                    <input type="text" value={form.address} onChange={setField('address')} placeholder="Dirección completa" />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Check-in *">
                      <input type="date" value={form.checkInDate} onChange={setField('checkInDate')} />
                    </Field>
                    <Field label="Check-out *">
                      <input type="date" value={form.checkOutDate} onChange={setField('checkOutDate')} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Hora entrada">
                      <input type="time" value={form.checkInTime} onChange={setField('checkInTime')} />
                    </Field>
                    <Field label="Hora salida">
                      <input type="time" value={form.checkOutTime} onChange={setField('checkOutTime')} />
                    </Field>
                  </div>
                  <Field label="Nº confirmación">
                    <input type="text" value={form.confirmationNo} onChange={setField('confirmationNo')} placeholder="ABC123456" />
                  </Field>
                  <AmountInput
                    label={costLabelFor(splitMode)}
                    value={form.cost}
                    onChange={v => setForm(prev => ({ ...prev, cost: v }))}
                    currency={costCurrency}
                    onCurrencyChange={setCostCurrency}
                    tripCurrency={tripCurrency}
                    conversion={conv}
                  />
                  <SplitModeSelector
                    mode={splitMode}
                    onModeChange={setSplitMode}
                    cost={conv.cost}
                    members={members ?? []}
                    viewerId={viewerId}
                    splitMemberIds={splitMemberIds}
                    onSplitMemberIdsChange={setSplitMemberIds}
                    splitCount={splitCount}
                    onSplitCountChange={setSplitCount}
                  />
                </>
              )}
            </div>

            {/* Footer */}
            {mode === 'manual' && (
              <div className="flex-shrink-0 px-5 pb-8 pt-3 border-t border-ink/[0.06]">
                <Button variant="primary" size="lg" fullWidth loading={saving} disabled={conv.pending} leadingIcon={editing ? <Check size={16} /> : undefined} onClick={handleSave}>
                  {editing ? 'Guardar cambios' : 'Guardar alojamiento'}
                </Button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )

  if (!mounted) return null
  return createPortal(sheet, document.body)
}

// ─── Hotel name autocomplete ──────────────────────────────────────────────────

function HotelNameInput({
  value,
  onChange,
  onSelect,
}: {
  value: string
  onChange: (v: string) => void
  onSelect: (s: { name: string; address: string; lat: number; lng: number }) => void
}) {
  const [suggestions, setSuggestions] = useState<HotelSuggestion[]>([])
  const [open,        setOpen]        = useState(false)
  const [loading,     setLoading]     = useState(false)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef  = useRef<HTMLDivElement>(null)

  const search = useCallback(async (q: string) => {
    if (!q.trim()) { setSuggestions([]); setOpen(false); return }
    setLoading(true)
    try {
      const results = await searchHotelSuggestions(q)
      setSuggestions(results)
      setOpen(results.length > 0)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleChange = (v: string) => {
    onChange(v)
    if (debounce.current) clearTimeout(debounce.current)
    debounce.current = setTimeout(() => search(v), 400)
  }

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={e => handleChange(e.target.value)}
          placeholder="Hotel Ritz, Airbnb Tokyo…"
          className="w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
          autoComplete="off"
        />
        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            <Loader2 size={13} className="animate-spin text-ink-faint" />
          </div>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-surface rounded-xl border border-ink/[0.08] shadow-hero overflow-hidden">
          {suggestions.map(s => (
            <button
              key={s.placeId}
              type="button"
              onMouseDown={e => {
                e.preventDefault()
                onSelect(s)
                setOpen(false)
                setSuggestions([])
              }}
              className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left hover:bg-surface-subtle transition-colors"
            >
              <MapPin size={13} className="flex-shrink-0 mt-0.5 text-brand-400" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink truncate">{s.name}</p>
                <p className="text-[11px] text-ink-faint truncate">{s.address}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── Field wrapper ────────────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-ink-muted">{label}</span>
      {React.cloneElement(children, {
        className: cn(
          'w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl',
          'focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink',
          (children.props as { className?: string }).className,
        ),
      })}
    </label>
  )
}

// React needs to be in scope for cloneElement
import React from 'react'
import { AttachmentList } from './AttachmentList'
