'use client'
import { useEffect, useMemo, useState } from 'react'
import { Bookmark, Car, Check, ChevronRight, Compass, Info, MapPin, PencilLine, Plus, Sparkles, Ticket, Trash2, Utensils } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { useCurrency, CURRENCIES } from '@/lib/context/CurrencyContext'
import { useAmountConversion } from '@/lib/hooks/useAmountConversion'
import { type AmountOriginal, savedOriginalOf, originalForWrite } from '@/lib/currency/convert'
import { readPreferredCurrency, writePreferredCurrency } from '@/lib/currency/preferred'
import { AmountInput } from './AmountInput'
import { getTripBookings, createTripBooking, updateTripBooking, deleteTripBooking, type BookingKind, type TripBooking } from '@/app/actions/bookings'
import { type TripAttachment } from '@/app/actions/attachments'
import { parseBookingEmail, type ParsedBooking } from '@/app/actions/ai'
import { track } from '@/lib/analytics'
import { AttachmentList } from './AttachmentList'
import { SplitModeSelector } from './SplitModeSelector'
import { CostEditor } from './CostEditor'
import { normalizeSplitMemberIds } from './SplitMembersPicker'
import { type BudgetMember, type SplitMode, costLabelFor, splitModeOf } from '@/lib/trips/budget'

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

/** Orden de la lista: por fecha de la reserva, las que no la tienen al final. */
const sortBookings = (list: TripBooking[]) =>
  [...list].sort((a, b) => (a.booking_date ?? '9999') < (b.booking_date ?? '9999') ? -1 : 1)

const fmtDate = (d: string | null) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) : null

export function BookingsSection({
  tripId, mode = 'general', tripPeopleCount, canEdit, ownerId, members, viewerId,
  bookings, setBookings, bookingsAvailable, online,
  attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted, parseEmail = parseBookingEmail,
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
  /** Ronda S4 — extractor del email; inyectable para el harness de debug
   *  (verificación sin llamar a la IA real). Por defecto, la server action. */
  parseEmail?: (text: string) => Promise<ParsedBooking[]>
}) {
  const currency = useCurrency()
  const carMode  = mode === 'car'
  const visibleKinds: BookingKind[] = carMode ? ['car'] : ['tour', 'ticket', 'restaurant', 'other']

  const [adding,    setAdding]    = useState(false)
  const [saving,    setSaving]    = useState(false)
  // Ronda S5 — editar: el MISMO formulario de alta, precargado desde la
  // reserva y mostrado en el sitio de su tarjeta. null = alta.
  const [editingId, setEditingId] = useState<string | null>(null)

  // Form
  const [kind,   setKind]   = useState<BookingKind>(carMode ? 'car' : 'tour')
  const [title,  setTitle]  = useState('')
  const [date,   setDate]   = useState('')
  const [time,   setTime]   = useState('')
  const [endDate, setEndDate] = useState('')
  const [location, setLocation] = useState('')
  const [confirmationNo, setConfirmationNo] = useState('')
  const [cost, setCost] = useState('')
  // Ronda S4 — moneda del importe (recordada por viaje; la del email si la trae).
  const [costCurrency, setCostCurrency] = useState(currency)
  const editingBooking = editingId ? bookings.find(b => b.id === editingId) ?? null : null
  const editSavedOriginal = editingBooking ? savedOriginalOf(editingBooking, currency) : null
  // Al editar sin tocar importe ni moneda se conserva el coste guardado (sin
  // reconvertir al cambio de hoy).
  const editSaved = useMemo(
    () => (editingBooking && editSavedOriginal && editingBooking.cost != null ? { cost: editingBooking.cost, original: editSavedOriginal } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editingBooking?.id, editingBooking?.cost, editSavedOriginal?.amount, editSavedOriginal?.currency],
  )
  const conv = useAmountConversion(cost, costCurrency, currency, { enabled: adding, saved: editSaved })
  const [splitMode, setSplitMode] = useState<SplitMode>(DEFAULT_SPLIT_MODE[carMode ? 'car' : 'tour'])
  const [splitCount, setSplitCount] = useState(2)
  const [splitMemberIds, setSplitMemberIds] = useState<string[] | null>(null)
  const [notes, setNotes] = useState('')

  // Ronda S4 — alta desde email: mismo par de modos que AddFlightSheet
  // (Pegar email por defecto al abrir; Manual tras extraer o a elección).
  const [addMode,   setAddMode]   = useState<'manual' | 'email'>('email')
  const [emailText, setEmailText] = useState('')
  const [parsing,   setParsing]   = useState(false)
  const [parsed,    setParsed]    = useState<ParsedBooking[]>([])
  const [parsedIdx, setParsedIdx] = useState(0)

  // Ronda S3 — refresco silencioso al abrir la sección (stale-while-revalidate,
  // sin esqueleto: los datos ya pintaron desde la precarga de la página).
  // Gateado por `online` para no disparar nada con la app sin red (y para que
  // el debug harness de props-only no dispare una POST real al montar).
  useEffect(() => {
    if (!online) return
    getTripBookings(tripId).then(res => { if (res.available) setBookings(res.bookings) }).catch(() => {})
  }, [tripId, online, setBookings])

  /** Precarga el formulario con una reserva extraída del email (el chip del
   *  tipo queda YA elegido por la IA, editable). */
  const fillFrom = (p: ParsedBooking) => {
    // En Transporte (mode car): si la IA devuelve otro tipo pero hay fecha de
    // devolución, es un coche; si no, se respeta lo que clasificó.
    const k: BookingKind = carMode && p.kind !== 'car' && p.endDate ? 'car' : p.kind
    const mode = DEFAULT_SPLIT_MODE[k]
    const people = p.people != null && p.people > 1 ? p.people : null
    // El modelo devuelve el TOTAL de la reserva; en un modo "por persona" el
    // campo de coste es el precio de UNA persona.
    const unit = p.cost != null && people && mode === 'per_person' ? Math.round((p.cost / people) * 100) / 100 : p.cost
    const noteParts = [p.notes, people ? `Para ${people} personas` : null].filter(Boolean)
    const detected = p.currency?.toUpperCase()
    setCostCurrency(detected && CURRENCIES.includes(detected) ? detected : readPreferredCurrency(tripId, currency))
    setKind(k); setSplitMode(mode); setSplitCount(2); setSplitMemberIds(null)
    setTitle(p.title)
    setDate(p.bookingDate ?? ''); setTime(p.bookingTime ? p.bookingTime.slice(0, 5) : '')
    setEndDate(p.endDate ?? '')
    setLocation(p.location ?? ''); setConfirmationNo(p.confirmationNo ?? '')
    setCost(unit != null ? String(unit) : '')
    setNotes(noteParts.join(' · '))
  }

  const resetForm = () => {
    setTitle(''); setDate(''); setTime(''); setEndDate(''); setLocation(''); setConfirmationNo(''); setCost(''); setNotes('')
    setSplitCount(2); setSplitMemberIds(null)
    setEmailText(''); setParsed([]); setParsedIdx(0); setAddMode('email')
    setCostCurrency(readPreferredCurrency(tripId, currency))
  }

  const openAdd = (k: BookingKind) => {
    setKind(k); setSplitMode(DEFAULT_SPLIT_MODE[k])
    resetForm()
    setAdding(true)
  }

  const closeAdd = () => { setAdding(false); setEditingId(null); resetForm() }

  /** Ronda S5 — abre el formulario en modo edición con todos los campos de la reserva. */
  const openEdit = (b: TripBooking) => {
    const saved = savedOriginalOf(b, currency)
    setEditingId(b.id)
    setKind(b.kind)
    setTitle(b.title)
    setDate(b.booking_date ?? ''); setTime(b.booking_time ? b.booking_time.slice(0, 5) : '')
    setEndDate(b.end_date ?? '')
    setLocation(b.location ?? ''); setConfirmationNo(b.confirmation_no ?? '')
    setCost(saved ? String(saved.amount) : b.cost != null ? String(b.cost) : '')
    setCostCurrency(saved?.currency ?? currency)
    setSplitMode(splitModeOf(b)); setSplitCount(Math.max(2, b.split_count)); setSplitMemberIds(b.split_member_ids ?? null)
    setNotes(b.notes ?? '')
    setEmailText(''); setParsed([]); setParsedIdx(0)
    setAddMode('manual')
    setAdding(true)
  }

  const handleParse = async () => {
    if (!emailText.trim()) return
    setParsing(true)
    try {
      const results = await parseEmail(emailText)
      if (results.length === 0) {
        toast.error('No se encontró ninguna reserva en el texto. Prueba con más texto del email o añádela a mano.')
        return
      }
      setParsed(results)
      setParsedIdx(0)
      fillFrom(results[0])
      setAddMode('manual')
      toast.success(results.length > 1 ? `${results.length} reservas encontradas` : 'Datos extraídos del email')
    } catch {
      toast.error('No se pudieron extraer los datos')
    } finally {
      setParsing(false)
    }
  }

  const submit = async () => {
    if (!title.trim()) { toast.error('Ponle un título a la reserva'); return }

    // Ronda S5 — editar: optimista en la lista compartida (D18) con revert si
    // la acción devuelve error; el formulario se cierra sin esperar.
    if (editingId) {
      const prev = bookings.find(b => b.id === editingId)
      if (!prev) { closeAdd(); return }
      const original = originalForWrite(conv.original, savedOriginalOf(prev, currency) != null)
      const fields = {
        kind,
        title: title.trim(),
        bookingDate:    date || null,
        bookingTime:    time || null,
        endDate:        kind === 'car' ? (endDate || null) : null,
        location:       location.trim() || null,
        confirmationNo: confirmationNo.trim() || null,
        cost:           conv.cost,
        notes:          notes.trim() || null,
        isShared:       splitMode !== 'personal',
        splitCount:     splitMode === 'personal' ? 1 : splitCount,
        splitMemberIds: splitMode !== 'personal' ? normalizeSplitMemberIds(splitMemberIds, members) : null,
        splitMode,
        original,
      }
      const next: TripBooking = {
        ...prev,
        kind: fields.kind, title: fields.title,
        booking_date: fields.bookingDate, booking_time: fields.bookingTime, end_date: fields.endDate,
        location: fields.location, confirmation_no: fields.confirmationNo, cost: fields.cost, notes: fields.notes,
        is_shared: fields.isShared, split_count: fields.splitCount, split_mode: splitMode,
        split_member_ids: fields.splitMemberIds ?? undefined,
        ...(original !== undefined && { amount_original: original?.amount ?? null, currency_original: original?.currency ?? null }),
      }
      const id = editingId
      setBookings(list => sortBookings(list.map(b => b.id === id ? next : b)))
      if (conv.cost != null) writePreferredCurrency(tripId, costCurrency)
      closeAdd()
      try {
        const res = await updateTripBooking(id, tripId, fields)
        if (!res.ok) throw new Error(res.error)
        toast.success('Reserva actualizada')
      } catch (err) {
        setBookings(list => sortBookings(list.map(b => b.id === id ? prev : b)))
        toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar')
      }
      return
    }

    setSaving(true)
    let created: TripBooking | null = null
    try {
      const res = await createTripBooking({
      tripId, kind, title,
      bookingDate:    date || null,
      bookingTime:    time || null,
      endDate:        kind === 'car' ? (endDate || null) : null,
      location:       location || null,
      confirmationNo: confirmationNo || null,
      cost:           conv.cost,
      original:       conv.original,
      notes:          notes.trim() || null,
      isShared:       splitMode !== 'personal',
      splitCount,
      splitMemberIds: splitMode !== 'personal' ? normalizeSplitMemberIds(splitMemberIds, members) : null,
      splitMode,
      })
      if (!res.ok) throw new Error(res.error)
      created = res.data
    } catch (err) {
      setSaving(false)
      toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar')
      return
    }
    setSaving(false)
    if (!created) { toast.error('No se pudo guardar. ¿Está aplicada la migración 026?'); return }
    setBookings(prev => sortBookings([...prev, created]))
    track('booking_created', { kind })
    if (conv.cost != null) writePreferredCurrency(tripId, costCurrency)

    // Varias reservas del mismo email: avanza a la siguiente sin cerrar.
    const nextIdx = parsedIdx + 1
    if (nextIdx < parsed.length) {
      setParsedIdx(nextIdx)
      fillFrom(parsed[nextIdx])
      toast.success(`Reserva ${parsedIdx + 1} guardada. Revisa la ${nextIdx + 1}.`)
      return
    }
    const fromEmail = parsed.length > 0
    setAdding(false)
    resetForm()
    setSplitMode(DEFAULT_SPLIT_MODE[kind])
    toast.success(fromEmail ? 'Reserva guardada' : 'Reserva añadida')
  }

  const remove = async (b: TripBooking) => {
    setBookings(prev => prev.filter(x => x.id !== b.id))
    const ok = await deleteTripBooking(b.id, tripId)
    if (!ok) { setBookings(prev => [...prev, b]); toast.error('No se pudo eliminar') }
  }

  // Edición de coste/reparto desde la tarjeta (Ronda H) — optimista con
  // revert si falla; el mensaje de error ya viene legible (Bug D).
  const handleCostChange = async (bookingId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => {
    const prev = bookings.find(b => b.id === bookingId) ?? null
    setBookings(list => list.map(b => b.id === bookingId ? { ...b, cost, is_shared: isShared, split_count: splitCount, paid_by: paidBy, split_member_ids: splitMemberIds, split_mode: splitMode, amount_original: original?.amount ?? null, currency_original: original?.currency ?? null } : b))
    try {
      const res = await updateTripBooking(bookingId, tripId, { cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original: originalForWrite(original, prev != null && savedOriginalOf(prev, currency) != null) })
      // Ronda S4 — la acción DEVUELVE el error (en producción lanzar lo sanitiza).
      if (!res.ok) throw new Error(res.error)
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
          onClick={() => openAdd('car')}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
        >
          <Car size={16} />
          Añadir coche de alquiler
        </button>
      </div>
    )
  }

  const formBox = (
            <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 space-y-3">
              {/* Modo de alta — mismo par que AddFlightSheet (solo antes de extraer) */}
              {parsed.length === 0 && !editingId && (
                <div className="flex gap-2">
                  {([['email', 'Pegar email', true], ['manual', 'Manual', false]] as const).map(([m, label, hasIcon]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAddMode(m)}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all',
                        addMode === m ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted',
                      )}
                    >
                      {hasIcon && <Sparkles size={11} />}
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {addMode === 'email' ? (
                <>
                  <textarea
                    value={emailText}
                    onChange={e => setEmailText(e.target.value)}
                    rows={9}
                    placeholder="Pega aquí el email de confirmación (tour, entrada, restaurante, coche de alquiler, pase…)"
                    className="w-full text-sm text-ink bg-surface-subtle border border-ink/[0.08] rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                  />
                  <Button
                    variant="primary" size="lg" fullWidth
                    loading={parsing}
                    disabled={!emailText.trim()}
                    leadingIcon={<Sparkles size={16} />}
                    onClick={handleParse}
                  >
                    {parsing ? 'Extrayendo datos…' : 'Extraer datos'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setAddMode('manual')}
                    className="w-full text-xs text-ink-faint hover:text-ink-muted py-1 transition-colors"
                  >
                    O añadir manualmente
                  </button>
                  <Button variant="ghost" size="sm" onClick={closeAdd}>
                    Cancelar
                  </Button>
                </>
              ) : (
              <>
              {editingId && (
                <p className="font-semibold text-ink">Editar reserva</p>
              )}
              {parsed.length > 1 && (
                <p className="text-xs text-ink-faint">Reserva {parsedIdx + 1} de {parsed.length}</p>
              )}
              {/* Aviso suave: el email parece de otra sección (sin navegar solo) */}
              {parsed[parsedIdx]?.suggestedSection && (
                <div className="flex items-start gap-2 rounded-xl bg-surface-subtle border border-ink/[0.06] px-3 py-2.5">
                  <Info size={14} className="text-brand-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-ink-muted">
                    {parsed[parsedIdx].suggestedSection === 'flights'
                      ? 'Esto parece un vuelo, tren o bus · Añádelo en Transporte'
                      : 'Esto parece un hotel · Añádelo en Hospedaje'}
                  </p>
                </div>
              )}

              {/* Kind selector (fijo a coche en Transporte, salvo que la IA
                  haya clasificado otra cosa: entonces se ve y es editable) */}
              {(!carMode || (parsed.length > 0 && kind !== 'car')) && (
              <div className="flex gap-1.5 flex-wrap">
                {(carMode ? (Object.keys(KINDS) as BookingKind[]) : visibleKinds).map(k => {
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
                autoFocus={!editingId}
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

              <AmountInput
                label={costLabelFor(splitMode)}
                value={cost}
                onChange={setCost}
                currency={costCurrency}
                onCurrencyChange={setCostCurrency}
                tripCurrency={currency}
                conversion={conv}
              />

              <input
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Notas (opcional)"
                className="w-full px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
              />

              <SplitModeSelector
                mode={splitMode}
                onModeChange={setSplitMode}
                cost={conv.cost}
                members={members}
                viewerId={viewerId}
                splitMemberIds={splitMemberIds}
                onSplitMemberIdsChange={setSplitMemberIds}
                splitCount={splitCount}
                onSplitCountChange={setSplitCount}
              />

              <div className="flex gap-2">
                <Button
                  variant="primary" size="sm" loading={saving} disabled={conv.pending}
                  leadingIcon={parsedIdx < parsed.length - 1 ? <ChevronRight size={13} /> : <Check size={13} />}
                  onClick={submit}
                >
                  {editingId ? 'Guardar cambios' : parsedIdx < parsed.length - 1 ? `Guardar y ver reserva ${parsedIdx + 2} de ${parsed.length}` : 'Guardar reserva'}
                </Button>
                <Button variant="ghost" size="sm" onClick={closeAdd}>
                  Cancelar
                </Button>
              </div>
              </>
              )}
            </div>
  )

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
            canEdit && adding && editingId === b.id ? <div key={b.id}>{formBox}</div> : (
            <BookingCard
              key={b.id}
              booking={b}
              onEdit={() => openEdit(b)}
              tripPeopleCount={tripPeopleCount}
              onDelete={() => remove(b)}
              onCostChange={(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original) => handleCostChange(b.id, cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original)}
              canEdit={canEdit}
              ownerId={ownerId}
              members={members}
              viewerId={viewerId}
              attachments={attachments}
              attachmentsAvailable={attachmentsAvailable}
              onAttachmentUploaded={onAttachmentUploaded}
              onAttachmentDeleted={onAttachmentDeleted}
            />
            )
          ))}

          {!canEdit ? null : adding ? (
            editingId ? null : formBox
          ) : (
            <button
              onClick={() => openAdd(carMode ? 'car' : 'tour')}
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

function BookingCard({ booking, tripPeopleCount, onDelete, onEdit, onCostChange, canEdit, ownerId, members, viewerId, attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted }: {
  booking: TripBooking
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
  const cfg  = KINDS[booking.kind] ?? KINDS.other
  const Icon = cfg.icon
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
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5', cfg.tile)}>
            <Icon size={18} className={cfg.color} />
          </div>
          <div className="min-w-0 flex-1">
            {canEdit ? (
              <button type="button" onClick={onEdit} className="block max-w-full text-left font-semibold text-ink leading-tight truncate">{booking.title}</button>
            ) : (
              <p className="font-semibold text-ink leading-tight truncate">{booking.title}</p>
            )}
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
            {booking.notes && (
              <p className="text-xs text-ink-faint mt-1">{booking.notes}</p>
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
                tripId={booking.trip_id}
                amountOriginal={booking.amount_original}
                currencyOriginal={booking.currency_original}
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
          <div className="flex items-center flex-shrink-0 -mt-1.5 -mr-1.5">
            <button
              onClick={onEdit}
              title="Editar"
              aria-label="Editar reserva"
              className="w-11 h-11 flex items-center justify-center rounded-lg text-ink-faint hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-[opacity,color] duration-150"
            >
              <PencilLine size={16} />
            </button>
            <button
              onClick={onDelete}
              className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 opacity-0 group-hover:opacity-100 transition-[opacity,color] duration-150"
              aria-label="Eliminar reserva"
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
