'use client'
import { useEffect, useState } from 'react'
import { Bookmark, Car, Check, Compass, MapPin, Plus, Ticket, Trash2, Utensils } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { useCurrency } from '@/lib/context/CurrencyContext'
import { getTripBookings, createTripBooking, updateTripBooking, deleteTripBooking, type BookingKind, type TripBooking } from '@/app/actions/bookings'
import { type TripAttachment } from '@/app/actions/attachments'
import { track } from '@/lib/analytics'
import { AttachmentList } from './AttachmentList'
import { SplitModeSelector } from './SplitModeSelector'
import { CostEditor } from './CostEditor'
import { normalizeSplitMemberIds } from './SplitMembersPicker'
import { type BudgetMember, type SplitMode, costLabelFor } from '@/lib/trips/budget'

// Ronda S2 — default del modo de reparto al crear una reserva nueva: un
// billete/entrada (ticket) o un tour guiado se cobra POR CABEZA → 'per_person'
// (mismo motivo que el transporte); coche de alquiler/restaurante/otra son un
// total que se reparte → 'group'.
const DEFAULT_SPLIT_MODE: Record<BookingKind, SplitMode> = {
  car: 'group', tour: 'per_person', ticket: 'per_person', restaurant: 'group', other: 'group',
}

// Reservas del viaje sobre la tabla trip_bookings, repartidas en dos sitios:
// el coche de alquiler vive bajo Transporte (mode="car") y el resto (tour,
// entrada, restaurante…) en su propia sección "Reservas" (mode="general").
// Cada reserva admite adjuntos (PDF/entrada).

const KINDS: Record<BookingKind, { label: string; icon: React.ElementType; tile: string; color: string; placeholder: string }> = {
  car:        { label: 'Coche',       icon: Car,      tile: 'bg-amber-100 dark:bg-amber-500/15',     color: 'text-amber-600 dark:text-amber-300',     placeholder: 'Alquiler Hertz · Toyota Yaris' },
  tour:       { label: 'Tour',        icon: Compass,  tile: 'bg-emerald-100 dark:bg-emerald-500/15', color: 'text-emerald-600 dark:text-emerald-300', placeholder: 'Tour por el monte Fuji' },
  ticket:     { label: 'Entrada',     icon: Ticket,   tile: 'bg-purple-100 dark:bg-purple-500/15',   color: 'text-purple-600 dark:text-purple-300',   placeholder: 'Museo Ghibli · 14:00' },
  restaurant: { label: 'Restaurante', icon: Utensils, tile: 'bg-orange-100 dark:bg-orange-500/15',   color: 'text-orange-600 dark:text-orange-300',   placeholder: 'Cena en Ichiran Shibuya' },
  other:      { label: 'Otra',        icon: Bookmark, tile: 'bg-sky-100 dark:bg-sky-500/15',         color: 'text-sky-600 dark:text-sky-300',         placeholder: 'Consigna de equipaje' },
}

const fmtDate = (d: string | null) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) : null

export function BookingsSection({
  tripId, mode = 'general', tripPeopleCount, canEdit, ownerId, members, viewerId,
  bookings, setBookings, bookingsAvailable, online,
  attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted,
}: {
  tripId: string
  mode?: 'car' | 'general'
  tripPeopleCount: number
  canEdit: boolean
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" y quién mira (default al crear un gasto nuevo). */
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  /** Ronda S3 — fuente única en TripDetailView (D17), precargada en la
   *  página: esta sección ya no fetchea al montar (antes era la única que
   *  disparaba su server action al abrirse, 1-3s en frío). El setter es el
   *  mismo useState de TripDetailView, igual que stays/flights. */
  bookings: TripBooking[]
  setBookings: React.Dispatch<React.SetStateAction<TripBooking[]>>
  bookingsAvailable: boolean
  /** Señal online/offline única de TripDetailView — gatea el refresco en
   *  segundo plano de abajo (sin esto, el debug harness de props-only
   *  dispararía una POST real al montar). */
  online: boolean
  attachments: TripAttachment[]
  attachmentsAvailable: boolean
  onAttachmentUploaded: (att: TripAttachment) => void
  onAttachmentDeleted: (id: string) => void
}) {
  const currency = useCurrency()
  const carMode  = mode === 'car'
  const visibleKinds: BookingKind[] = carMode ? ['car'] : ['tour', 'ticket', 'restaurant', 'other']

  const [adding,    setAdding]    = useState(false)
  const [saving,    setSaving]    = useState(false)

  // Form
  const [kind,   setKind]   = useState<BookingKind>(carMode ? 'car' : 'tour')
  const [title,  setTitle]  = useState('')
  const [date,   setDate]   = useState('')
  const [time,   setTime]   = useState('')
  const [endDate, setEndDate] = useState('')
  const [location, setLocation] = useState('')
  const [confirmationNo, setConfirmationNo] = useState('')
  const [cost, setCost] = useState('')
  const [splitMode, setSplitMode] = useState<SplitMode>(DEFAULT_SPLIT_MODE[carMode ? 'car' : 'tour'])
  const [splitCount, setSplitCount] = useState(2)
  const [splitMemberIds, setSplitMemberIds] = useState<string[] | null>(null)

  // Ronda S3 — refresco silencioso al abrir la sección (stale-while-revalidate,
  // sin esqueleto: los datos ya pintaron desde la precarga de la página).
  // Gateado por `online` para no disparar nada con la app sin red (y para que
  // el debug harness de props-only no dispare una POST real al montar).
  useEffect(() => {
    if (!online) return
    getTripBookings(tripId).then(res => { if (res.available) setBookings(res.bookings) }).catch(() => {})
  }, [tripId, online, setBookings])

  const submit = async () => {
    if (!title.trim()) { toast.error('Ponle un título a la reserva'); return }
    setSaving(true)
    let created: TripBooking | null = null
    try {
      created = await createTripBooking({
      tripId, kind, title,
      bookingDate:    date || null,
      bookingTime:    time || null,
      endDate:        kind === 'car' ? (endDate || null) : null,
      location:       location || null,
      confirmationNo: confirmationNo || null,
      cost:           cost.trim() ? parseFloat(cost) : null,
      isShared:       splitMode !== 'personal',
      splitCount,
      splitMemberIds: splitMode !== 'personal' ? normalizeSplitMemberIds(splitMemberIds, members) : null,
      splitMode,
      })
    } catch (err) {
      setSaving(false)
      toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar')
      return
    }
    setSaving(false)
    if (!created) { toast.error('No se pudo guardar. ¿Está aplicada la migración 026?'); return }
    setBookings(prev => [...prev, created].sort((a, b) => (a.booking_date ?? '9999') < (b.booking_date ?? '9999') ? -1 : 1))
    track('booking_created', { kind })
    setAdding(false)
    setTitle(''); setDate(''); setTime(''); setEndDate(''); setLocation(''); setConfirmationNo(''); setCost('')
    setSplitMode(DEFAULT_SPLIT_MODE[kind]); setSplitCount(2); setSplitMemberIds(null)
    toast.success('Reserva añadida')
  }

  const remove = async (b: TripBooking) => {
    setBookings(prev => prev.filter(x => x.id !== b.id))
    const ok = await deleteTripBooking(b.id, tripId)
    if (!ok) { setBookings(prev => [...prev, b]); toast.error('No se pudo eliminar') }
  }

  // Edición de coste/reparto desde la tarjeta (Ronda H) — optimista con
  // revert si falla; el mensaje de error ya viene legible (Bug D).
  const handleCostChange = async (bookingId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode) => {
    const prev = bookings.find(b => b.id === bookingId) ?? null
    setBookings(list => list.map(b => b.id === bookingId ? { ...b, cost, is_shared: isShared, split_count: splitCount, paid_by: paidBy, split_member_ids: splitMemberIds, split_mode: splitMode } : b))
    try {
      await updateTripBooking(bookingId, tripId, { cost, isShared, splitCount, paidBy, splitMemberIds, splitMode })
    } catch (err) {
      if (prev) setBookings(list => list.map(b => b.id === bookingId ? prev : b))
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar')
    }
  }

  // Ronda S3 — sin esqueleto ni "Reintentar": bookings llega precargado por
  // props desde la página (nunca en blanco) y el refresco de arriba es
  // silencioso. El único estado degradado que queda es `bookingsAvailable`
  // (migración 026 no aplicada), igual que el resto de secciones.
  const visible = bookings.filter(b => visibleKinds.includes(b.kind))
  // En Transporte, el bloque de coche solo aparece si hay algo o al añadir
  if (carMode && bookingsAvailable && visible.length === 0 && !adding) {
    if (!canEdit) return null
    return (
      <div className="mt-8 max-w-xl">
        <button
          onClick={() => { setKind('car'); setSplitMode(DEFAULT_SPLIT_MODE.car); setAdding(true) }}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
        >
          <Car size={16} />
          Añadir coche de alquiler
        </button>
      </div>
    )
  }

  return (
    <div className={carMode ? 'mt-8 max-w-xl space-y-3' : 'max-w-xl space-y-3'}>
      {carMode && (
        <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-faint">Coche de alquiler</h3>
      )}

      {!bookingsAvailable ? (
        <div className="rounded-2xl border border-dashed border-ink/[0.12] bg-surface p-4">
          <p className="text-xs text-ink-muted">
            Las reservas necesitan la migración <span className="font-mono">026_trip_bookings.sql</span> en Supabase.
          </p>
        </div>
      ) : (
        <>
          {/* Empty state — mismo patrón que Hospedaje/Transporte */}
          {!carMode && visible.length === 0 && !adding && (
            <div className="flex flex-col items-center text-center py-12">
              <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
                <Ticket size={24} className="text-ink-faint" />
              </div>
              <p className="font-display text-display-xs text-ink font-semibold">Sin reservas</p>
              <p className="text-ink-muted text-sm mt-2 text-balance">
                Guarda tours, entradas con hora y restaurantes — con su confirmación, coste y PDFs adjuntos.
              </p>
            </div>
          )}

          {visible.map(b => (
            <BookingCard
              key={b.id}
              booking={b}
              tripPeopleCount={tripPeopleCount}
              onDelete={() => remove(b)}
              onCostChange={(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode) => handleCostChange(b.id, cost, isShared, splitCount, paidBy, splitMemberIds, splitMode)}
              canEdit={canEdit}
              ownerId={ownerId}
              members={members}
              viewerId={viewerId}
              attachments={attachments}
              attachmentsAvailable={attachmentsAvailable}
              onAttachmentUploaded={onAttachmentUploaded}
              onAttachmentDeleted={onAttachmentDeleted}
            />
          ))}

          {!canEdit ? null : adding ? (
            <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 space-y-3">
              {/* Kind selector (fijo a coche en Transporte) */}
              {!carMode && (
              <div className="flex gap-1.5 flex-wrap">
                {visibleKinds.map(k => {
                  const cfg = KINDS[k]
                  const KIcon = cfg.icon
                  const on = kind === k
                  return (
                    <button
                      key={k}
                      onClick={() => { setKind(k); setSplitMode(DEFAULT_SPLIT_MODE[k]) }}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors',
                        on ? 'bg-brand-400 text-white border-brand-400' : 'bg-surface-subtle text-ink-muted border-ink/[0.08] hover:text-ink',
                      )}
                    >
                      <KIcon size={12} />
                      {cfg.label}
                    </button>
                  )
                })}
              </div>
              )}

              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder={KINDS[kind].placeholder}
                autoFocus
                className="w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10.5px] font-medium text-ink-faint">{kind === 'car' ? 'Recogida' : 'Fecha'}</span>
                  <input type="date" value={date} onChange={e => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink" />
                </label>
                {kind === 'car' ? (
                  <label className="space-y-1">
                    <span className="text-[10.5px] font-medium text-ink-faint">Devolución</span>
                    <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink" />
                  </label>
                ) : (
                  <label className="space-y-1">
                    <span className="text-[10.5px] font-medium text-ink-faint">Hora</span>
                    <input type="time" value={time} onChange={e => setTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink" />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="Lugar (opcional)"
                  className="px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
                />
                <input
                  value={confirmationNo}
                  onChange={e => setConfirmationNo(e.target.value)}
                  placeholder="Nº confirmación (opcional)"
                  className="px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
                />
              </div>

              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={cost}
                onChange={e => setCost(e.target.value)}
                placeholder={`${costLabelFor(splitMode)} en ${currency} (opcional)`}
                className="w-full px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
              />

              <SplitModeSelector
                mode={splitMode}
                onModeChange={setSplitMode}
                cost={cost.trim() ? parseFloat(cost) : null}
                members={members}
                viewerId={viewerId}
                splitMemberIds={splitMemberIds}
                onSplitMemberIdsChange={setSplitMemberIds}
                splitCount={splitCount}
                onSplitCountChange={setSplitCount}
              />

              <div className="flex gap-2">
                <Button variant="primary" size="sm" loading={saving} leadingIcon={<Check size={13} />} onClick={submit}>
                  Guardar reserva
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => { const k = carMode ? 'car' : 'tour'; setKind(k); setSplitMode(DEFAULT_SPLIT_MODE[k]); setAdding(true) }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
            >
              <Plus size={16} />
              {carMode ? 'Añadir coche de alquiler' : 'Añadir reserva (tour, entrada, restaurante…)'}
            </button>
          )}
        </>
      )}
    </div>
  )
}

// ─── Booking card ─────────────────────────────────────────────────────────────

function BookingCard({ booking, tripPeopleCount, onDelete, onCostChange, canEdit, ownerId, members, viewerId, attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted }: {
  booking: TripBooking
  tripPeopleCount: number
  onDelete: () => void
  onCostChange: (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode) => Promise<void>
  canEdit: boolean
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  attachments: TripAttachment[]
  attachmentsAvailable: boolean
  onAttachmentUploaded: (att: TripAttachment) => void
  onAttachmentDeleted: (id: string) => void
}) {
  const cfg  = KINDS[booking.kind] ?? KINDS.other
  const Icon = cfg.icon
  const [savingCost, setSavingCost] = useState(false)
  const handleCost = async (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode) => {
    setSavingCost(true)
    await onCostChange(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode)
    setSavingCost(false)
  }
  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5', cfg.tile)}>
            <Icon size={18} className={cfg.color} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink leading-tight truncate">{booking.title}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
              <span className={cn('text-[10.5px] font-semibold uppercase tracking-wide', cfg.color)}>{cfg.label}</span>
              {(booking.booking_date || booking.booking_time) && (
                <p className="text-xs text-ink-muted">
                  {fmtDate(booking.booking_date)}
                  {booking.booking_time && <span className="text-ink-faint"> · {booking.booking_time.slice(0, 5)}</span>}
                  {booking.kind === 'car' && booking.end_date && <span> → {fmtDate(booking.end_date)}</span>}
                </p>
              )}
            </div>
            {booking.location && (
              <p className="flex items-center gap-1 text-xs text-ink-faint mt-1 truncate">
                <MapPin size={10} className="flex-shrink-0" />{booking.location}
              </p>
            )}
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              {booking.confirmation_no && (
                <p className="text-[11px] text-ink-faint font-mono">Conf: {booking.confirmation_no}</p>
              )}
              <CostEditor
                cost={booking.cost}
                isShared={booking.is_shared}
                splitCount={booking.split_count}
                tripPeopleCount={tripPeopleCount}
                saving={savingCost}
                onSave={handleCost}
                className="text-xs font-semibold text-ink"
                readOnly={!canEdit}
                paidBy={booking.paid_by}
                ownerId={ownerId}
                members={members}
                viewerId={viewerId}
                splitMemberIds={booking.split_member_ids}
                splitMode={booking.split_mode}
              />
            </div>
            <AttachmentList
              tripId={booking.trip_id} parentType="booking" parentId={booking.id}
              attachments={attachments.filter(a => a.parent_type === 'booking' && a.parent_id === booking.id)}
              available={attachmentsAvailable}
              onUploaded={onAttachmentUploaded}
              onDeleted={onAttachmentDeleted}
            />
          </div>
        </div>
        {canEdit && (
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 opacity-0 group-hover:opacity-100 transition-[opacity,color] duration-150 flex-shrink-0"
            aria-label="Eliminar reserva"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </div>
  )
}
