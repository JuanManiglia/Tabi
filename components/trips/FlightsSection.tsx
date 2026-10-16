'use client'
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Plane, Plus, X, Trash2, ArrowRight, Loader2, Sparkles, ChevronRight, MapPin, PencilLine, Check } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/Button'
import { type Flight, type TransportType, TRANSPORT_CONFIG } from '@/lib/trips/flights'
import { createFlight, updateFlight, deleteFlight, type FlightInput } from '@/app/actions/flights'
import { parseFlightEmail, type ParsedFlight, searchCitySuggestions, type CitySuggestion } from '@/app/actions/ai'
import { type TripAttachment } from '@/app/actions/attachments'
import { AttachmentList } from './AttachmentList'
import { SplitModeSelector } from './SplitModeSelector'
import { CostEditor } from './CostEditor'
import { useCurrency, CURRENCIES } from '@/lib/context/CurrencyContext'
import { useAmountConversion } from '@/lib/hooks/useAmountConversion'
import { type AmountOriginal, savedOriginalOf, originalForWrite } from '@/lib/currency/convert'
import { readPreferredCurrency, writePreferredCurrency } from '@/lib/currency/preferred'
import { AmountInput } from './AmountInput'
import { normalizeSplitMemberIds } from './SplitMembersPicker'
import { type BudgetMember, type SplitMode, costLabelFor, splitModeOf } from '@/lib/trips/budget'
import { type DayWithPlaces } from '@/lib/trips/places'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { type TravelMode } from '@/lib/trips/routes'
import { type SegmentRoute } from '@/lib/offline/segmentRoutes'
import { type RouteResult } from '@/app/actions/routes'
import { TripSegmentsOfflineCard } from './TripSegmentsOfflineCard'

interface Props {
  tripId: string
  flights: Flight[]
  setFlights: React.Dispatch<React.SetStateAction<Flight[]>>
  /** 1 + colaboradores aceptados — prefill del reparto al marcar "Gasto compartido". */
  tripPeopleCount: number
  /** Ronda I — false para un colaborador 'viewer': sin alta, sin borrado, coste de solo lectura. */
  canEdit: boolean
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros seleccionables
   *  en "Es un gasto de…" y quién mira (default al crear un gasto nuevo). */
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
  /** F5 — "Trayectos del viaje · sin conexión" (TripSegmentsOfflineCard),
   *  montada arriba de la lista de vuelos. Mismos datos compartidos de
   *  TripDetailView que ya usan el itinerario y el mapa. */
  itinerary: DayWithPlaces[]
  items: PlaceMap
  segmentModes: Record<string, TravelMode>
  segmentDurations: Record<string, number | null>
  segmentRoutes: Record<string, SegmentRoute>
  online: boolean
  onSegmentSaved: (key: string, result: RouteResult) => void
  /** Ronda S3 — lista compartida de adjuntos de TripDetailView (D17); cada
   *  tarjeta filtra la suya antes de pasarla a AttachmentList, que ya no
   *  fetchea por su cuenta (N+1 antes). */
  attachments: TripAttachment[]
  attachmentsAvailable: boolean
  onAttachmentUploaded: (att: TripAttachment) => void
  onAttachmentDeleted: (id: string) => void
}

const fmtDate = (d: string | null) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) : null

const fmtTime = (t: string | null) => t?.slice(0, 5) ?? null

/** Orden de la lista: por fecha de salida, los que no la tienen al final. */
function sortFlights(list: Flight[]): Flight[] {
  return [...list].sort((a, b) => {
    if (!a.departure_date && !b.departure_date) return 0
    if (!a.departure_date) return 1
    if (!b.departure_date) return -1
    return a.departure_date.localeCompare(b.departure_date)
  })
}

export function FlightsSection({ tripId, flights, setFlights, tripPeopleCount, canEdit, ownerId, members, viewerId, itinerary, items, segmentModes, segmentDurations, segmentRoutes, online, onSegmentSaved, attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted }: Props) {
  const [sheetOpen, setSheet] = useState(false)
  // Ronda S5 — editor completo: la MISMA hoja de alta con `initial`. `editing`
  // se conserva al cerrar (para que la hoja haga su animación de salida) y
  // `editNonce` fuerza una hoja nueva en cada apertura, con el estado recién
  // sembrado desde la fila actual.
  const [editing, setEditing] = useState<Flight | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editNonce, setEditNonce] = useState(0)
  const tripCurrency = useCurrency()

  const handleCreated = (flight: Flight) => {
    setFlights(prev => sortFlights([...prev, flight]))
  }

  const openEditor = (flight: Flight) => {
    setEditing(flight)
    setEditNonce(n => n + 1)
    setEditOpen(true)
  }

  // Ronda S5 — guardar el editor completo: optimista en la lista compartida
  // (D18, reordena por fecha de salida) con revert si la acción devuelve error.
  const handleEdit = async (flightId: string, input: FlightInput) => {
    const prev = flights.find(f => f.id === flightId)
    if (!prev) return
    const { tripId: _t, original, ...fields } = input
    void _t
    const mode = input.splitMode ?? splitModeOf(prev)
    const next: Flight = {
      ...prev,
      transport_type: input.transportType ?? 'flight',
      airline: input.airline ?? null,
      flight_number: input.flightNumber ?? null,
      departure_airport: input.departureAirport ?? null,
      departure_city: input.departureCity ?? null,
      departure_date: input.departureDate ?? null,
      departure_time: input.departureTime ?? null,
      arrival_airport: input.arrivalAirport ?? null,
      arrival_city: input.arrivalCity ?? null,
      arrival_date: input.arrivalDate ?? null,
      arrival_time: input.arrivalTime ?? null,
      confirmation_no: input.confirmationNo ?? null,
      cost: input.cost ?? null,
      notes: input.notes ?? null,
      is_shared: mode !== 'personal',
      split_count: input.splitCount ?? prev.split_count,
      split_mode: mode,
      split_member_ids: input.splitMemberIds ?? undefined,
      ...(original !== undefined && { amount_original: original?.amount ?? null, currency_original: original?.currency ?? null }),
    }
    setFlights(list => sortFlights(list.map(f => f.id === flightId ? next : f)))
    try {
      const res = await updateFlight(flightId, tripId, { ...fields, original })
      if (!res.ok) throw new Error(res.error)
      toast.success('Transporte actualizado')
    } catch (err) {
      setFlights(list => sortFlights(list.map(f => f.id === flightId ? prev : f)))
      toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar el transporte')
    }
  }

  const handleDelete = async (id: string) => {
    setFlights(prev => prev.filter(f => f.id !== id))
    try {
      await deleteFlight(id, tripId)
      toast.success('Vuelo eliminado')
    } catch {
      toast.error('No se pudo eliminar')
    }
  }

  // Edición de coste/reparto desde la tarjeta (Ronda H) — optimista con
  // revert si falla; el mensaje de error ya viene legible (Bug D).
  const handleCostChange = async (flightId: string, cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => {
    const prev = flights.find(f => f.id === flightId) ?? null
    setFlights(list => list.map(f => f.id === flightId ? { ...f, cost, is_shared: isShared, split_count: splitCount, paid_by: paidBy, split_member_ids: splitMemberIds, split_mode: splitMode, amount_original: original?.amount ?? null, currency_original: original?.currency ?? null } : f))
    try {
      const res = await updateFlight(flightId, tripId, { cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original: originalForWrite(original, prev != null && savedOriginalOf(prev, tripCurrency) != null) })
      // Ronda S4 — la acción DEVUELVE el error (en producción lanzar lo sanitiza).
      if (!res.ok) throw new Error(res.error)
    } catch (err) {
      if (prev) setFlights(list => list.map(f => f.id === flightId ? prev : f))
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar')
    }
  }

  return (
    <div className="max-w-xl space-y-3">
      <TripSegmentsOfflineCard
        tripId={tripId}
        itinerary={itinerary}
        items={items}
        segmentModes={segmentModes}
        segmentDurations={segmentDurations}
        segmentRoutes={segmentRoutes}
        online={online}
        onSegmentSaved={onSegmentSaved}
      />

      {flights.length === 0 ? (
        <div className="flex flex-col items-center text-center py-12">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <Plane size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">Sin transportes</p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            Añade vuelos, trenes o buses pegando el email de confirmación o manualmente.
          </p>
        </div>
      ) : (
        flights.map(flight => (
          <FlightCard
            key={flight.id}
            flight={flight}
            tripPeopleCount={tripPeopleCount}
            onDelete={() => handleDelete(flight.id)}
            onEdit={() => openEditor(flight)}
            onCostChange={(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original) => handleCostChange(flight.id, cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original)}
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

      {canEdit && (
        <button
          onClick={() => setSheet(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-ink/[0.08] hover:border-brand-400/40 text-sm text-ink-muted hover:text-brand-400 transition-colors"
        >
          <Plus size={16} />
          Añadir transporte
        </button>
      )}

      {canEdit && (
        <AddFlightSheet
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
        <AddFlightSheet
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

// ─── Flight card ──────────────────────────────────────────────────────────────

function FlightCard({ flight, tripPeopleCount, onDelete, onEdit, onCostChange, canEdit, ownerId, members, viewerId, attachments, attachmentsAvailable, onAttachmentUploaded, onAttachmentDeleted }: {
  flight: Flight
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
  const [savingCost, setSavingCost] = useState(false)
  const handleCost = async (cost: number | null, isShared: boolean, splitCount: number, paidBy: string | null, splitMemberIds: string[] | null, splitMode: SplitMode, original: AmountOriginal | null) => {
    setSavingCost(true)
    await onCostChange(cost, isShared, splitCount, paidBy, splitMemberIds, splitMode, original)
    setSavingCost(false)
  }
  const depDate  = fmtDate(flight.departure_date)
  const depTime  = fmtTime(flight.departure_time)
  const arrDate  = fmtDate(flight.arrival_date)
  const arrTime  = fmtTime(flight.arrival_time)
  const sameDay  = flight.departure_date === flight.arrival_date
  const cfg      = TRANSPORT_CONFIG[(flight.transport_type as TransportType) ?? 'flight'] ?? TRANSPORT_CONFIG.flight
  const Icon     = cfg.icon

  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-4 group">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5', cfg.tile)}>
            <Icon size={18} className={cfg.color} />
          </div>

          <div className="min-w-0 flex-1">
            {/* Operator + number */}
            {canEdit ? (
              <button type="button" onClick={onEdit} className="block max-w-full text-left font-semibold text-ink leading-tight">
                {[flight.airline, flight.flight_number].filter(Boolean).join(' · ') || cfg.label}
              </button>
            ) : (
              <p className="font-semibold text-ink leading-tight">
                {[flight.airline, flight.flight_number].filter(Boolean).join(' · ') || cfg.label}
              </p>
            )}

            {/* Route */}
            <div className="flex items-center gap-1.5 mt-1.5 text-sm">
              <div className="text-center">
                {flight.departure_airport && (
                  <span className="font-bold text-ink text-base tracking-wide">{flight.departure_airport}</span>
                )}
                {flight.departure_city && (
                  <p className="text-[11px] text-ink-faint leading-none mt-0.5">{flight.departure_city}</p>
                )}
              </div>
              <ArrowRight size={14} className="text-ink-faint flex-shrink-0" />
              <div className="text-center">
                {flight.arrival_airport && (
                  <span className="font-bold text-ink text-base tracking-wide">{flight.arrival_airport}</span>
                )}
                {flight.arrival_city && (
                  <p className="text-[11px] text-ink-faint leading-none mt-0.5">{flight.arrival_city}</p>
                )}
              </div>
            </div>

            {/* Dates + times */}
            {(depDate || depTime || arrTime) && (
              <p className="text-xs text-ink-muted mt-1.5">
                {depDate && <span>{depDate}</span>}
                {depTime && <span className="text-ink-faint"> · {depTime}</span>}
                {arrTime && (
                  <>
                    <span className="text-ink-faint"> → </span>
                    {!sameDay && arrDate && <span>{arrDate} · </span>}
                    <span className="text-ink-faint">{arrTime}</span>
                  </>
                )}
              </p>
            )}

            {/* Confirmation + cost */}
            <div className="flex items-center gap-3 mt-1.5 flex-wrap">
              {flight.confirmation_no && (
                <p className="text-[11px] text-ink-faint font-mono">Conf: {flight.confirmation_no}</p>
              )}
              <CostEditor
                cost={flight.cost}
                isShared={flight.is_shared}
                splitCount={flight.split_count}
                tripPeopleCount={tripPeopleCount}
                saving={savingCost}
                onSave={handleCost}
                tripId={flight.trip_id}
                amountOriginal={flight.amount_original}
                currencyOriginal={flight.currency_original}
                className="text-xs font-semibold text-ink"
                readOnly={!canEdit}
                paidBy={flight.paid_by}
                ownerId={ownerId}
                members={members}
                viewerId={viewerId}
                splitMemberIds={flight.split_member_ids}
                splitMode={flight.split_mode}
              />
            </div>

            {/* Adjuntos (billete, PDF) */}
            <AttachmentList
              tripId={flight.trip_id} parentType="flight" parentId={flight.id}
              attachments={attachments.filter(a => a.parent_type === 'flight' && a.parent_id === flight.id)}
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
              aria-label="Editar transporte"
              className="w-11 h-11 flex items-center justify-center rounded-lg text-ink-faint hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-[opacity,color] duration-150"
            >
              <PencilLine size={16} />
            </button>
            <button
              onClick={onDelete}
              className="p-1.5 rounded-lg text-ink-faint hover:text-red-500 opacity-0 group-hover:opacity-100 transition-[opacity,color] duration-150"
              aria-label="Eliminar vuelo"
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
  transportType: 'flight' as TransportType,
  airline: '', flightNumber: '',
  departureAirport: '', departureCity: '', departureDate: '', departureTime: '',
  arrivalAirport: '', arrivalCity: '', arrivalDate: '', arrivalTime: '',
  confirmationNo: '', cost: '', notes: '',
}
type FormState = typeof EMPTY_FORM

function parsedToForm(p: ParsedFlight): FormState {
  return {
    // Ronda R (R8) — el email puede ser tren/bus/shinkansen, no solo vuelo;
    // 'flight' sigue siendo el default si el modelo no pudo clasificarlo.
    transportType:    p.transportType ?? 'flight',
    airline:          p.airline           ?? '',
    flightNumber:     p.flightNumber      ?? '',
    departureAirport: p.departureAirport  ?? '',
    departureCity:    p.departureCity     ?? '',
    departureDate:    p.departureDate     ?? '',
    departureTime:    p.departureTime     ?? '',
    arrivalAirport:   p.arrivalAirport    ?? '',
    arrivalCity:      p.arrivalCity       ?? '',
    arrivalDate:      p.arrivalDate       ?? '',
    arrivalTime:      p.arrivalTime       ?? '',
    confirmationNo:   p.confirmationNo    ?? '',
    cost:             p.cost != null ? String(p.cost) : '',
    notes:            '',
  }
}

/** Fila guardada → estado del formulario (modo edición). El importe se muestra
 *  como se tecleó (original en su moneda) si lo hay; si no, el coste guardado. */
function flightToForm(f: Flight, tripCurrency: string): FormState {
  const saved = savedOriginalOf(f, tripCurrency)
  const cost = saved ? saved.amount : f.cost
  return {
    transportType:    (f.transport_type as TransportType | null) ?? 'flight',
    airline:          f.airline ?? '',
    flightNumber:     f.flight_number ?? '',
    departureAirport: f.departure_airport ?? '',
    departureCity:    f.departure_city ?? '',
    departureDate:    f.departure_date ?? '',
    departureTime:    f.departure_time?.slice(0, 5) ?? '',
    arrivalAirport:   f.arrival_airport ?? '',
    arrivalCity:      f.arrival_city ?? '',
    arrivalDate:      f.arrival_date ?? '',
    arrivalTime:      f.arrival_time?.slice(0, 5) ?? '',
    confirmationNo:   f.confirmation_no ?? '',
    cost:             cost != null ? String(cost) : '',
    notes:            f.notes ?? '',
  }
}

function AddFlightSheet({ open, initial, onSaveEdit, tripId, tripPeopleCount, members, viewerId, onClose, onCreated }: {
  /** Ronda S5 — con `initial` la hoja es el editor completo de esa fila. */
  initial?: Flight
  onSaveEdit?: (input: FlightInput) => void
  open: boolean
  tripId: string
  tripPeopleCount: number
  members?: BudgetMember[]
  viewerId?: string | null
  onClose: () => void
  onCreated: (f: Flight) => void
}) {
  const editing = initial != null
  const [mode,      setMode]     = useState<'manual' | 'email'>(initial ? 'manual' : 'email')
  const [emailText, setEmail]    = useState('')
  const [parsing,   setParsing]  = useState(false)
  const [parsed,    setParsed]   = useState<ParsedFlight[]>([])
  const [parsedIdx, setParsedIdx]= useState(0)
  const tripCurrency = useCurrency()
  const [form,      setForm]     = useState<FormState>(() => initial ? flightToForm(initial, tripCurrency) : EMPTY_FORM)
  // Ronda S2 — transporte (todos los tipos, incl. ferry) nace en 'per_person':
  // un billete es un precio POR CABEZA, no un total a repartir (bug real que
  // motivó esta ronda — vuelos guardados como gasto personal del dueño).
  const [splitMode, setSplitMode] = useState<SplitMode>(() => initial ? splitModeOf(initial) : 'per_person')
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

  const applyParsedCurrency = (p: ParsedFlight) => {
    const c = p.currency?.toUpperCase()
    if (c && CURRENCIES.includes(c)) setCostCurrency(c)
  }

  const resetAll = () => {
    setMode('email'); setEmail(''); setParsed([]); setParsedIdx(0)
    setForm(EMPTY_FORM)
    setSplitMode('per_person'); setSplitCount(2); setSplitMemberIds(null)
  }

  const setField = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }))

  const handleParse = async () => {
    if (!emailText.trim()) return
    setParsing(true)
    try {
      const results = await parseFlightEmail(emailText)
      setParsed(results)
      setParsedIdx(0)
      setForm(parsedToForm(results[0]))
      applyParsedCurrency(results[0])
      setMode('manual')
      toast.success(
        results.length > 1
          ? `${results.length} vuelos encontrados`
          : 'Datos extraídos del email',
      )
    } catch {
      toast.error('No se pudieron extraer los datos')
    } finally {
      setParsing(false)
    }
  }

  // Hotfix — el botón y los toasts decían siempre "vuelo" aunque el tipo fuera tren/bus/ferry.
  const typeLabel = TRANSPORT_CONFIG[form.transportType]?.label ?? 'Transporte'
  const handleSave = async () => {
    setSaving(true)
    try {
      const input: FlightInput = {
        tripId,
        transportType:    form.transportType,
        airline:          form.airline.trim()          || null,
        flightNumber:     form.flightNumber.trim()     || null,
        departureAirport: form.departureAirport.trim()  || null,
        departureCity:    form.departureCity.trim()    || null,
        departureDate:    form.departureDate           || null,
        departureTime:    form.departureTime           || null,
        arrivalAirport:   form.arrivalAirport.trim()    || null,
        arrivalCity:      form.arrivalCity.trim()      || null,
        arrivalDate:      form.arrivalDate             || null,
        arrivalTime:      form.arrivalTime             || null,
        confirmationNo:   form.confirmationNo.trim()   || null,
        cost:             conv.cost,
        original:         editing ? originalForWrite(conv.original, savedOriginal != null) : conv.original,
        notes:            form.notes.trim()            || null,
        isShared:         splitMode !== 'personal',
        splitCount: splitMode === 'personal' ? 1 : splitCount,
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
      const res = await createFlight(input)
      if (!res.ok) throw new Error(res.error)
      const flight = res.data
      onCreated(flight)
      if (conv.cost != null) writePreferredCurrency(tripId, costCurrency)

      // If more segments from email, advance
      const nextIdx = parsedIdx + 1
      if (nextIdx < parsed.length) {
        setParsedIdx(nextIdx)
        setForm(parsedToForm(parsed[nextIdx]))
        applyParsedCurrency(parsed[nextIdx])
        toast.success(`${typeLabel} ${parsedIdx + 1} guardado. Revisa el ${typeLabel.toLowerCase()} ${nextIdx + 1}.`)
      } else {
        toast.success(`${typeLabel} guardado`)
        resetAll()
        onClose()
      }
    } catch (err) {
      // D19 — el mensaje real de Supabase (RLS, columna ausente, CHECK) en vez de un genérico.
      toast.error(err instanceof Error ? `No se pudo guardar: ${err.message}` : 'No se pudo guardar el transporte')
    } finally {
      setSaving(false)
    }
  }

  const multipleSegments = parsed.length > 1

  const sheet = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 z-40"
            onClick={() => { if (!editing) resetAll(); onClose() }}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 inset-x-0 z-50 bg-surface rounded-t-3xl shadow-hero max-w-xl mx-auto max-h-[92vh] flex flex-col"
          >
            {/* Handle + header */}
            <div className="flex-shrink-0 px-5 pt-3 pb-4 border-b border-ink/[0.06]">
              <div className="w-10 h-1 bg-ink/10 rounded-full mx-auto mb-4" />
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-ink">{editing ? 'Editar transporte' : 'Añadir transporte'}</p>
                  {multipleSegments && mode === 'manual' && (
                    <p className="text-xs text-ink-faint mt-0.5">
                      Segmento {parsedIdx + 1} de {parsed.length}
                    </p>
                  )}
                </div>
                <button onClick={() => { if (!editing) resetAll(); onClose() }} className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-faint">
                  <X size={18} />
                </button>
              </div>

              {/* Mode toggle (only before parsing) */}
              {parsed.length === 0 && !editing && (
                <div className="flex gap-2 mt-3">
                  {([['email', 'Pegar email', true], ['manual', 'Manual', false]] as const).map(([m, label, hasIcon]) => (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      className={cn(
                        'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all',
                        mode === m ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted',
                      )}
                    >
                      {hasIcon && <Sparkles size={11} />}
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {mode === 'email' ? (
                <>
                  <textarea
                    value={emailText}
                    onChange={e => setEmail(e.target.value)}
                    rows={9}
                    placeholder="Pega aquí el texto del email de confirmación del vuelo (Vueling, Iberia, Ryanair, Booking Flights…)"
                    className="w-full text-sm text-ink bg-surface-subtle border border-ink/[0.08] rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint"
                  />
                  <button
                    onClick={handleParse}
                    disabled={!emailText.trim() || parsing}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 disabled:opacity-60 transition-colors"
                  >
                    {parsing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                    {parsing ? 'Extrayendo vuelos…' : 'Extraer con IA'}
                  </button>
                  <button
                    onClick={() => setMode('manual')}
                    className="w-full text-xs text-ink-faint hover:text-ink-muted py-1 transition-colors"
                  >
                    O añadir manualmente
                  </button>
                </>
              ) : (
                <>
                  {/* Transport type */}
                  <div className="flex gap-2">
                    {(Object.keys(TRANSPORT_CONFIG) as TransportType[]).map(t => {
                      const c = TRANSPORT_CONFIG[t]
                      const Icon = c.icon
                      const active = form.transportType === t
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, transportType: t }))}
                          className={cn(
                            'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-semibold transition-colors',
                            active
                              ? 'border-brand-400/50 bg-brand-50 text-brand-500'
                              : 'border-ink/[0.08] bg-surface-subtle text-ink-muted hover:text-ink',
                          )}
                        >
                          <Icon size={14} />
                          {c.label}
                        </button>
                      )
                    })}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Compañía">
                      <input type="text" value={form.airline} onChange={setField('airline')} placeholder="Iberia, Renfe, JR…" />
                    </Field>
                    <Field label="Número">
                      <input type="text" value={form.flightNumber} onChange={setField('flightNumber')} placeholder="IB6251 / Nozomi 21" />
                    </Field>
                  </div>

                  <Separator label="Salida" />

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-xs font-medium text-ink-muted">Ciudad</span>
                      <CityInput
                        value={form.departureCity}
                        onChange={v => setForm(prev => ({ ...prev, departureCity: v }))}
                        placeholder="Madrid"
                      />
                    </div>
                    <Field label="Estación / Aeropuerto">
                      <input type="text" value={form.departureAirport} onChange={setField('departureAirport')} placeholder="MAD / Tokyo Sta." maxLength={20} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Fecha">
                      <input type="date" value={form.departureDate} onChange={setField('departureDate')} />
                    </Field>
                    <Field label="Hora">
                      <input type="time" value={form.departureTime} onChange={setField('departureTime')} />
                    </Field>
                  </div>

                  <Separator label="Llegada" />

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-xs font-medium text-ink-muted">Ciudad</span>
                      <CityInput
                        value={form.arrivalCity}
                        onChange={v => setForm(prev => ({ ...prev, arrivalCity: v }))}
                        placeholder="Tokyo"
                      />
                    </div>
                    <Field label="Estación / Aeropuerto">
                      <input type="text" value={form.arrivalAirport} onChange={setField('arrivalAirport')} placeholder="NRT / Kyoto Sta." maxLength={20} />
                    </Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Fecha llegada">
                      <input type="date" value={form.arrivalDate} onChange={setField('arrivalDate')} />
                    </Field>
                    <Field label="Hora llegada">
                      <input type="time" value={form.arrivalTime} onChange={setField('arrivalTime')} />
                    </Field>
                  </div>

                  <Separator label="Reserva" />

                  <Field label="Nº confirmación">
                    <input type="text" value={form.confirmationNo} onChange={setField('confirmationNo')} placeholder="ABC12345" />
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
                  <Field label="Notas">
                    <input type="text" value={form.notes} onChange={setField('notes')} placeholder="Equipaje incluido, asiento…" />
                  </Field>
                </>
              )}
            </div>

            {/* Footer */}
            {mode === 'manual' && (
              <div className="flex-shrink-0 px-5 pb-8 pt-3 border-t border-ink/[0.06]">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={saving}
                  disabled={conv.pending}
                  leadingIcon={editing ? <Check size={16} /> : multipleSegments && parsedIdx < parsed.length - 1 ? <ChevronRight size={16} /> : <Plus size={16} />}
                  onClick={handleSave}
                >
                  {editing ? 'Guardar cambios' : multipleSegments && parsedIdx < parsed.length - 1 ? `Guardar y ver ${typeLabel.toLowerCase()} ${parsedIdx + 2}` : `Guardar ${typeLabel.toLowerCase()}`}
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function Separator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-px bg-ink/[0.06]" />
      <span className="text-[10px] font-semibold text-ink-faint uppercase tracking-wide">{label}</span>
      <div className="flex-1 h-px bg-ink/[0.06]" />
    </div>
  )
}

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

// ─── City autocomplete ────────────────────────────────────────────────────────

function CityInput({ value, onChange, placeholder }: {
  value: string
  onChange: (v: string) => void
  placeholder: string
}) {
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([])
  const [open,    setOpen]    = useState(false)
  const [loading, setLoading] = useState(false)
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef  = useRef<HTMLDivElement>(null)

  const search = useCallback(async (q: string) => {
    if (!q.trim()) { setSuggestions([]); setOpen(false); return }
    setLoading(true)
    try {
      const results = await searchCitySuggestions(q)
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
          placeholder={placeholder}
          autoComplete="off"
          className="w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint"
        />
        {loading && (
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
            <Loader2 size={12} className="animate-spin text-ink-faint" />
          </div>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-surface rounded-xl border border-ink/[0.08] shadow-hero overflow-hidden">
          {suggestions.map((s, i) => (
            <button
              key={i}
              type="button"
              onMouseDown={e => {
                e.preventDefault()
                onChange(s.city)
                setOpen(false)
                setSuggestions([])
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-surface-subtle transition-colors"
            >
              <MapPin size={11} className="flex-shrink-0 text-brand-400" />
              <span className="text-sm text-ink truncate">{s.city}</span>
              {s.country && <span className="text-[11px] text-ink-faint ml-auto flex-shrink-0">{s.country}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
