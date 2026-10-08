'use client'
import { useState, useEffect, useCallback } from 'react'
import { PencilLine, Check, Wallet, BadgePercent, Car } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type TripWithStatus } from '@/lib/trips/queries'
import { type DayWithPlaces } from '@/lib/trips/places'
import { type Accommodation } from '@/lib/trips/accommodations'
import { type Flight, type TransportType, TRANSPORT_CONFIG } from '@/lib/trips/flights'
import { type PlaceMap } from '@/components/itinerary/ItineraryBoard'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { updateTripCurrency } from '@/app/actions/trips'
import { getTripBookings, type TripBooking } from '@/app/actions/bookings'
import { getTripMemberBudgets, upsertMyBudget, type MemberBudget } from '@/app/actions/memberBudgets'
import { computeBudgetTotals, type BudgetMember } from '@/lib/trips/budget'
import { useCurrency, currencySymbol, CURRENCIES } from '@/lib/context/CurrencyContext'
import { LedgerSection } from './LedgerSection'

interface Props {
  trip: TripWithStatus
  itinerary: DayWithPlaces[]
  items: PlaceMap
  stays: Accommodation[]
  flights: Flight[]
  onCurrencyChange: (currency: string) => void
  /** Ronda I — false para un colaborador 'viewer': sin editar presupuesto ni tocar el ledger. */
  canEdit: boolean
  /** Ronda O — dueño del viaje (fallback de paid_by), miembros del viaje
   *  (dueño + colaboradores aceptados) y quién mira (mi anillo/mi fila). */
  ownerId: string
  members: BudgetMember[]
  viewerId: string | null
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n)

/** Días que quedan de viaje para repartir lo disponible — viaje futuro: su
 *  duración completa; en curso: de hoy al fin inclusive; pasado: null (no
 *  tiene sentido un "€/día restante" para un viaje que ya terminó). */
function daysRemainingInTrip(trip: TripWithStatus): number | null {
  if (trip.status === 'past' || !trip.start_date || !trip.end_date) return null
  const end = new Date(trip.end_date + 'T00:00:00')
  if (trip.status === 'planning') {
    const start = new Date(trip.start_date + 'T00:00:00')
    return Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.max(1, Math.round((end.getTime() - today.getTime()) / 86400000) + 1)
}

// Standard VAT rates for tax-free tourist shopping (refundable at departure)
const TAX_FREE_RATES: Record<string, { rate: number; name: string }> = {
  'Spain':            { rate: 0.21, name: 'España' },
  'España':           { rate: 0.21, name: 'España' },
  'France':           { rate: 0.20, name: 'Francia' },
  'Francia':          { rate: 0.20, name: 'Francia' },
  'Germany':          { rate: 0.19, name: 'Alemania' },
  'Alemania':         { rate: 0.19, name: 'Alemania' },
  'Italy':            { rate: 0.22, name: 'Italia' },
  'Italia':           { rate: 0.22, name: 'Italia' },
  'Portugal':         { rate: 0.23, name: 'Portugal' },
  'Netherlands':      { rate: 0.21, name: 'Países Bajos' },
  'Países Bajos':     { rate: 0.21, name: 'Países Bajos' },
  'Belgium':          { rate: 0.21, name: 'Bélgica' },
  'Bélgica':          { rate: 0.21, name: 'Bélgica' },
  'Austria':          { rate: 0.20, name: 'Austria' },
  'Switzerland':      { rate: 0.077, name: 'Suiza' },
  'Suiza':            { rate: 0.077, name: 'Suiza' },
  'Japan':            { rate: 0.10, name: 'Japón' },
  'Japón':            { rate: 0.10, name: 'Japón' },
  'South Korea':      { rate: 0.10, name: 'Corea del Sur' },
  'Corea del Sur':    { rate: 0.10, name: 'Corea del Sur' },
  'Singapore':        { rate: 0.09, name: 'Singapur' },
  'Singapur':         { rate: 0.09, name: 'Singapur' },
  'United Arab Emirates': { rate: 0.05, name: 'Emiratos Árabes' },
  'Emiratos Árabes Unidos': { rate: 0.05, name: 'Emiratos Árabes' },
  'Australia':        { rate: 0.10, name: 'Australia' },
  'Norway':           { rate: 0.25, name: 'Noruega' },
  'Noruega':          { rate: 0.25, name: 'Noruega' },
  'Sweden':           { rate: 0.25, name: 'Suecia' },
  'Suecia':           { rate: 0.25, name: 'Suecia' },
  'Denmark':          { rate: 0.25, name: 'Dinamarca' },
  'Dinamarca':        { rate: 0.25, name: 'Dinamarca' },
}

// Ronda S2 — orden fijo del sub-desglose de Transporte bajo "Por categoría"
// (byTransportType/byTransportTypeMine, lib/trips/budget.ts); 'car' no vive
// en TRANSPORT_CONFIG (es un BookingKind, no un TransportType) así que su
// icono/etiqueta se resuelve aparte, mismo estilo que BookingsSection.
const TRANSPORT_BREAKDOWN_KEYS: Array<TransportType | 'car'> = ['flight', 'train', 'shinkansen', 'bus', 'ferry', 'car']

function transportBreakdownMeta(key: TransportType | 'car') {
  if (key === 'car') return { label: 'Coche de alquiler', icon: Car, color: 'text-amber-600 dark:text-amber-300' }
  return TRANSPORT_CONFIG[key]
}

export function BudgetTab({ trip, itinerary, items, stays, flights, onCurrencyChange, canEdit, ownerId, members, viewerId }: Props) {
  const currency  = useCurrency()
  const symbol    = currencySymbol(currency)

  // Ronda O — el presupuesto ya NO vive en trips.budget (columna heredada,
  // el código deja de leerla/escribirla): cada miembro lleva el suyo en
  // trip_member_budgets. Se carga su propia copia por cliente, igual que
  // bookings (no vive en TripDetailView todavía).
  const [memberBudgets, setMemberBudgets] = useState<MemberBudget[]>([])
  const reloadMemberBudgets = useCallback(() => {
    getTripMemberBudgets(trip.id).then(setMemberBudgets).catch(() => {})
  }, [trip.id])
  useEffect(() => { reloadMemberBudgets() }, [reloadMemberBudgets])
  const myBudget = memberBudgets.find(b => b.user_id === viewerId)?.budget ?? null
  // "Viaje entero" solo mide contra la SUMA si TODOS los miembros definieron
  // el suyo — si falta alguno, la suma mentiría (contaría 0 para quien no
  // definió, no "sin dato"). members.length<2 (viaje en solitario) también
  // cuenta como "completo": la suma es, sencillamente, mi propio presupuesto.
  const definedCount   = members.filter(m => memberBudgets.some(b => b.user_id === m.id)).length
  const allHaveBudget  = definedCount === members.length && members.length > 0
  const groupBudgetSum = allHaveBudget
    ? members.reduce((s, m) => s + (memberBudgets.find(b => b.user_id === m.id)?.budget ?? 0), 0)
    : null

  const [editingBudget, setEditingBudget] = useState(false)
  const [budgetInput,   setBudgetInput]   = useState(String(myBudget ?? ''))
  const [currencyInput, setCurrencyInput] = useState(currency)

  // Reservas (coche, tour, entrada, restaurante…) — igual que BookingsSection,
  // el presupuesto se carga su propia copia por cliente (no vive en
  // TripDetailView todavía; degrada a [] pre-migración 026/033).
  const [bookings, setBookings] = useState<TripBooking[]>([])
  useEffect(() => {
    getTripBookings(trip.id).then(res => setBookings(res.bookings)).catch(() => {})
  }, [trip.id])

  // Live totals from shared items state — funde places + hospedaje +
  // transporte + reservas, cada uno con su propio reparto (Ronda G), ahora
  // atribuidos por persona (paid_by, Ronda O).
  const allPlaces = itinerary.flatMap(d => items[d.id] ?? [])
  const {
    personalTotal, groupTotal, myGroupShare, totalSpent, myTotal, porPersona, myPersonalTotal,
    byCategory, byCategoryMine, byDay: byDayTotals, byDayMine: byDayMineTotals,
    byTransportType, byTransportTypeMine,
  } = computeBudgetTotals(itinerary, items, stays, flights, bookings, ownerId, members, viewerId)

  // Mi presupuesto es PERSONAL (cada uno lleva el suyo, Ronda O) — por
  // defecto la cabecera, el desglose por categoría y el por-día se miden
  // contra MI gasto (myTotal), nunca el gasto íntegro del grupo (Ronda H2: un
  // hotel de 200€ ÷2 antes comía 200 del presupuesto en vez de 100). El
  // toggle deja ver "Viaje entero" para el panorama completo, pero el
  // presupuesto contra el que se mide también cambia con la vista: mi fila,
  // o la suma de todas (si están todas definidas).
  const [view, setView] = useState<'mine' | 'trip'>('mine')
  const spent          = view === 'mine' ? myTotal : totalSpent
  const spentSecondary = view === 'mine' ? totalSpent : myTotal
  const secondaryLabel = view === 'mine' ? 'Coste total del viaje' : 'Tu parte'
  const activeBudget   = view === 'mine' ? myBudget : groupBudgetSum

  const hasBudget  = activeBudget != null && activeBudget > 0
  const remaining  = hasBudget ? activeBudget - spent : null
  const isOver     = hasBudget && spent > activeBudget

  // Anillo (Feature C) — % real sin capar (isOver puede pasar de 100, el
  // relleno visual sí se capa a 360° pero el número del centro no miente).
  // Coral hasta el 80%; 80-100% ámbar de aviso; superado el 100%, rojo.
  const pctRaw     = hasBudget ? (spent / activeBudget!) * 100 : 0
  const pctDisplay = Math.round(pctRaw)
  const ringFillPct = Math.min(pctRaw, 100)
  const ringColor  = pctRaw > 100 ? '#ef4444' : pctRaw >= 80 ? '#f59e0b' : '#ff6b6b'

  // €/día restante — mismo `remaining` de arriba, ya conmutado por el toggle;
  // sin sentido si ya no queda nada disponible o el viaje no tiene días que
  // repartir por delante (pasado, o sin fechas).
  const daysLeft = daysRemainingInTrip(trip)
  const perDayRemaining = remaining != null && remaining > 0 && daysLeft != null && daysLeft > 0
    ? remaining / daysLeft
    : null

  // By category — buckets Hospedaje/Transporte ya fusionados con stays/
  // flights/bookings dentro de computeBudgetTotals. Coherente con la vista activa.
  const activeByCategory = view === 'mine' ? byCategoryMine : byCategory
  const sortedCats = Object.entries(activeByCategory).sort((a, b) => b[1] - a[1])
  const maxCat     = sortedCats[0]?.[1] ?? 1

  // Ronda S2 — sub-desglose de la fila Transporte (vuelos por tipo + coche de
  // alquiler), coherente con la vista activa (mine/trip). Solo los > 0.
  const activeTransportBreakdown = view === 'mine' ? byTransportTypeMine : byTransportType
  const transportBreakdownEntries = TRANSPORT_BREAKDOWN_KEYS
    .map(key => ({ key, amount: activeTransportBreakdown[key] }))
    .filter(e => e.amount > 0)

  // Tax Free: shopping expenses + first destination with known VAT rate
  const shoppingTotal = allPlaces
    .filter(p => p.category === 'shopping' && p.cost != null && p.cost > 0)
    .reduce((s, p) => s + (p.cost ?? 0), 0)

  const taxFreeInfo = (() => {
    for (const dest of trip.destinations) {
      const info = TAX_FREE_RATES[dest.country]
      if (info) return info
    }
    return null
  })()

  // VAT content of price-inclusive amount: spend * rate / (1 + rate)
  const taxFreeRefund = taxFreeInfo
    ? Math.round(shoppingTotal * taxFreeInfo.rate / (1 + taxFreeInfo.rate))
    : 0

  // By day — mismo orden que itinerary, zip con los totales ya calculados
  // (incluyen estancias/vuelos/reservas de ese día). Coherente con la vista activa.
  const activeByDayTotals = view === 'mine' ? byDayMineTotals : byDayTotals
  const byDay = itinerary.map((d, i) => ({ day: d, total: activeByDayTotals[i]?.total ?? 0 }))

  const openEdit = () => {
    setBudgetInput(myBudget != null ? String(myBudget) : '')
    setCurrencyInput(currency)
    setEditingBudget(true)
  }

  // Ronda O — el importe (mi fila en trip_member_budgets) y la moneda (sigue
  // siendo de nivel-viaje) ya son DOS acciones distintas bajo el mismo
  // formulario/botón — mismo UX que antes, dos escrituras. Optimista con
  // recarga (en vez de revert manual — es más simple con una lista que con
  // un único número) si falla.
  const saveBudget = async () => {
    const newBudget   = budgetInput ? parseFloat(budgetInput) : null
    const newCurrency = currencyInput
    setMemberBudgets(prev => {
      const rest = prev.filter(b => b.user_id !== viewerId)
      return newBudget != null && viewerId ? [...rest, { user_id: viewerId, budget: newBudget }] : rest
    })
    if (newCurrency !== currency) onCurrencyChange(newCurrency)
    setEditingBudget(false)
    try {
      if (viewerId) await upsertMyBudget(trip.id, newBudget)
      if (newCurrency !== currency) await updateTripCurrency(trip.id, newCurrency)
      toast.success('Presupuesto guardado')
    } catch {
      reloadMemberBudgets()
      if (newCurrency !== currency) onCurrencyChange(currency)
      toast.error('No se pudo guardar')
    }
  }

  return (
    <div className="max-w-xl space-y-4">

      {/* ── Vista: mi gasto vs. viaje entero — afecta cabecera, categorías y por-día ── */}
      {totalSpent > 0 && (
        <div className="flex gap-1 bg-surface-subtle rounded-xl p-1 w-fit">
          {([['mine', 'Mi gasto'], ['trip', 'Viaje entero']] as const).map(([v, label]) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors',
                view === v ? 'bg-surface shadow-sm text-ink' : 'text-ink-faint hover:text-ink-muted',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* ── Budget summary card ─────────────────────────────────────────── */}
      <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-ink">
            {view === 'mine' ? 'Mi presupuesto' : 'Presupuesto del viaje'}
          </p>
          {/* Ronda O — el lápiz SIEMPRE edita MI fila (trip_member_budgets),
              pase lo que pase con la vista activa: no hay forma de editar el
              presupuesto de otro desde aquí. */}
          {canEdit && !editingBudget && (
            myBudget != null ? (
              <button
                onClick={openEdit}
                className="flex items-center gap-1.5 text-xs text-ink-muted hover:text-brand-400 transition-colors"
              >
                <PencilLine size={12} />
                {symbol} {fmt(myBudget)}
              </button>
            ) : (
              <button
                onClick={openEdit}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-400 text-white text-xs font-semibold rounded-lg hover:bg-brand-500 transition-colors"
              >
                <PencilLine size={12} />
                Definir mi presupuesto
              </button>
            )
          )}
        </div>

        {editingBudget ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <select
                value={currencyInput}
                onChange={e => setCurrencyInput(e.target.value)}
                className="w-24 px-2 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30"
              >
                {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                type="number"
                min="0"
                value={budgetInput}
                onChange={e => setBudgetInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') saveBudget(); if (e.key === 'Escape') setEditingBudget(false) }}
                placeholder="Importe"
                autoFocus
                className="flex-1 px-3 py-2 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={saveBudget}
                className="flex items-center gap-1.5 px-4 py-2 bg-brand-400 text-white text-xs font-semibold rounded-xl hover:bg-brand-500 transition-colors"
              >
                <Check size={13} />Guardar
              </button>
              <button
                onClick={() => setEditingBudget(false)}
                className="px-3 py-2 text-xs text-ink-muted hover:text-ink rounded-xl hover:bg-surface-subtle transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : hasBudget ? (
          <>
            <div className="flex items-center gap-4">
              {/* Anillo de progreso — conic-gradient CSS puro, sin librerías.
                  El relleno se capa a 360° (no hay forma de dibujar más de un
                  círculo entero), pero el color escala a ámbar/rojo y el
                  número del centro muestra el % REAL sin capar. */}
              <div
                className="relative w-20 h-20 flex-shrink-0 rounded-full"
                style={{ background: `conic-gradient(${ringColor} ${ringFillPct}%, rgb(var(--surface-subtle)) ${ringFillPct}% 100%)` }}
              >
                <div className="absolute inset-[7px] rounded-full bg-surface flex items-center justify-center">
                  <p className="font-display text-lg font-bold tabular-nums" style={{ color: ringColor }}>
                    {pctDisplay}%
                  </p>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-faint">Llevo gastado</p>
                <p className="text-xl font-bold text-ink font-display tabular-nums leading-tight">
                  {symbol} {fmt(spent)}{' '}
                  <span className="text-sm font-normal text-ink-muted">de {symbol} {fmt(activeBudget!)}</span>
                </p>
                <p className="text-xs mt-0.5 tabular-nums">
                  {isOver ? (
                    <span className="text-red-500 font-medium">{symbol} {fmt(Math.abs(remaining!))} sobre el presupuesto</span>
                  ) : (
                    <span className="text-ink-faint">
                      {symbol} {fmt(remaining!)} disponibles
                      {perDayRemaining != null && <> · {symbol} {fmt(perDayRemaining)}/día restante</>}
                    </span>
                  )}
                </p>
                {/* Dato secundario claro: el presupuesto es personal (spent
                    arriba ya es "mi gasto" por defecto), pero el coste íntegro
                    del grupo siempre queda a la vista para no esconder la foto
                    completa. */}
                {groupTotal > 0 && (
                  <p className="text-[11px] text-ink-faint mt-1">
                    {secondaryLabel}: {symbol} {fmt(spentSecondary)}
                  </p>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Sin presupuesto (contra el que medir el %) para la vista
                activa. En "mine": no definí el mío. En "trip": falta al
                menos un miembro por definir el suyo — la suma mentiría si
                sumara solo los que sí tienen (Ronda O). */}
            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-bold text-ink font-display">
                  {symbol} {fmt(spent)}
                </p>
                <p className="text-xs text-ink-faint mt-0.5">gastado hasta ahora</p>
              </div>
            </div>
            {groupTotal > 0 && (
              <p className="text-[11px] text-ink-faint">
                {secondaryLabel}: {symbol} {fmt(spentSecondary)}
              </p>
            )}
            {view === 'trip' && members.length > 1 && (
              <p className="text-[11px] text-ink-faint">
                {definedCount} de {members.length} con presupuesto definido
              </p>
            )}
          </>
        )}
      </div>

      {/* ── Stat cards: Personal · Grupo · Mi parte ───────────────────────
          Ronda S — "Personal" coherente con la vista activa: en "Mi gasto"
          es SOLO lo mío (myPersonalTotal), no la suma de todos los
          colaboradores; en "Viaje entero" sigue siendo el total del grupo
          (personalTotal). "Grupo" muestra ÷N cuando el reparto es dinámico
          (2+ miembros) — mismo criterio que effectiveSplitCount. */}
      {totalSpent > 0 && (
        <div className="grid grid-cols-3 gap-3">
          <StatCard
            label="Personal"
            value={`${symbol} ${fmt(view === 'mine' ? myPersonalTotal : personalTotal)}`}
            hint={view === 'mine' ? 'mío' : 'de todos'}
          />
          <StatCard
            label="Grupo"
            value={`${symbol} ${fmt(groupTotal)}`}
            hint={members.length >= 2 ? `÷${members.length} personas` : undefined}
          />
          <StatCard
            label="Mi parte"
            value={`${symbol} ${fmt(myGroupShare)}`}
            highlight
            hint={groupTotal > 0 ? 'del grupo' : 'sin gastos compartidos'}
          />
        </div>
      )}

      {/* ── Por persona (Ronda O) — quién ha gastado qué. "compartidos" es
          shareOf por miembro (Ronda R, R7): con participantes reales
          (expense_split_members) puede ser distinto para cada uno; sin ellos
          (gasto antiguo o pre-039), el mismo cost/split_count de siempre. */}
      {totalSpent > 0 && porPersona.length > 1 && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-4">
          <p className="text-xs font-semibold text-ink-faint uppercase tracking-widest">Por persona</p>
          <div className="space-y-3">
            {(() => {
              const maxTotal = Math.max(...porPersona.map(p => p.total), 1)
              return porPersona.map(p => {
                const member = members.find(m => m.id === p.memberId)
                if (!member) return null
                const barPct = (p.total / maxTotal) * 100
                return (
                  <div key={p.memberId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PersonAvatar member={member} />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink truncate">
                            {member.id === viewerId ? 'Tú' : member.name}
                          </p>
                          <p className="text-[10.5px] text-ink-faint truncate">
                            personal {symbol} {fmt(p.personal)} · compartidos {symbol} {fmt(p.compartidos)}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-ink tabular-nums flex-shrink-0">{symbol} {fmt(p.total)}</span>
                    </div>
                    <div className="h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-400/60 rounded-full transition-all duration-500"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                )
              })
            })()}
          </div>
        </div>
      )}

      {/* ── Saldos del grupo (quién pagó qué) ───────────────────────────── */}
      <LedgerSection tripId={trip.id} canEdit={canEdit} />

      {/* ── Category breakdown ──────────────────────────────────────────── */}
      {sortedCats.length > 0 && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-4">
          <p className="text-xs font-semibold text-ink-faint uppercase tracking-widest">Por categoría</p>
          <div className="space-y-3">
            {sortedCats.map(([cat, amount]) => {
              const config  = CATEGORY_CONFIG[cat as keyof typeof CATEGORY_CONFIG]
              if (!config) return null
              const Icon    = config.icon
              const barPct  = (amount / maxCat) * 100
              const sharePct = spent > 0 ? Math.round((amount / spent) * 100) : 0
              return (
                <div key={cat} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className={cn('w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0', config.bg)}>
                        <Icon size={12} className={config.text} />
                      </div>
                      <span className="font-medium text-ink">{config.label}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-ink-faint">{sharePct}%</span>
                      <span className="font-semibold text-ink tabular-nums w-16 text-right">{symbol} {fmt(amount)}</span>
                    </div>
                  </div>
                  <div className="h-1.5 bg-surface-subtle rounded-full overflow-hidden ml-8">
                    <div
                      className="h-full bg-brand-400/60 rounded-full transition-all duration-500"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  {/* Ronda S2 — sub-desglose de Transporte por tipo (vuelos
                      por transport_type + coche de alquiler), colapsado bajo
                      su propia barra — solo los tipos con gasto > 0. */}
                  {cat === 'transport' && transportBreakdownEntries.length > 0 && (
                    <div className="ml-8 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {transportBreakdownEntries.map(({ key, amount }) => {
                        const meta = transportBreakdownMeta(key)
                        const Icon = meta.icon
                        return (
                          <span key={key} className="inline-flex items-center gap-1 text-[11px] text-ink-faint">
                            <Icon size={10} className={meta.color} />
                            {meta.label} {symbol} {fmt(amount)}
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── By day (bar chart) ──────────────────────────────────────────── */}
      {byDay.length > 0 && byDay.some(d => d.total > 0) && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">Por día</p>
            <p className="text-[11px] text-ink-faint">
              Máx · {symbol} {fmt(Math.max(...byDay.map(d => d.total)))}
            </p>
          </div>
          <DayBarChart byDay={byDay} symbol={symbol} />
        </div>
      )}

      {/* ── Tax Free ───────────────────────────────────────────────────── */}
      {shoppingTotal > 0 && taxFreeInfo && taxFreeRefund > 0 && (
        <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center flex-shrink-0">
              <BadgePercent size={13} className="text-emerald-600 dark:text-emerald-300" />
            </div>
            <p className="text-sm font-semibold text-ink">Tax Free estimado</p>
          </div>
          <div className="bg-emerald-50/60 dark:bg-emerald-500/[0.06] rounded-xl p-4 space-y-2.5">
            <div className="flex justify-between items-center">
              <p className="text-xs text-ink-muted">Compras en {taxFreeInfo.name}</p>
              <p className="text-xs font-semibold text-ink">{symbol} {fmt(shoppingTotal)}</p>
            </div>
            <div className="h-px bg-emerald-200/60 dark:bg-emerald-500/15" />
            <div className="flex justify-between items-center">
              <p className="text-xs text-ink-muted">IVA recuperable ({Math.round(taxFreeInfo.rate * 100)}%)</p>
              <p className="text-base font-bold text-emerald-600 dark:text-emerald-300">≈ {symbol} {fmt(taxFreeRefund)}</p>
            </div>
          </div>
          <p className="text-[10px] text-ink-faint leading-relaxed">
            Válido para residentes fuera de {taxFreeInfo.name}. Solicita el formulario en el comercio y preséntalo en la aduana al salir. El reembolso final puede variar según la gestora.
          </p>
        </div>
      )}

      {/* ── Empty state ─────────────────────────────────────────────────── */}
      {totalSpent === 0 && (
        <div className="flex flex-col items-center text-center py-10 max-w-xs mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center mb-4">
            <Wallet size={24} className="text-ink-faint" />
          </div>
          <p className="font-display text-display-xs text-ink font-semibold">Sin gastos aún</p>
          <p className="text-ink-muted text-sm mt-2 text-balance">
            Añade el coste de cada actividad directamente desde el itinerario para ver el resumen aquí.
          </p>
        </div>
      )}
    </div>
  )
}

function PersonAvatar({ member }: { member: BudgetMember }) {
  if (member.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={member.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
  }
  return (
    <div className="w-7 h-7 rounded-full bg-brand-400/15 text-brand-500 flex items-center justify-center text-[11px] font-bold flex-shrink-0">
      {member.name.slice(0, 1).toUpperCase()}
    </div>
  )
}

function StatCard({ label, value, hint, highlight }: { label: string; value: string; hint?: string; highlight?: boolean }) {
  return (
    <div className={cn(
      'rounded-2xl border p-3.5 flex flex-col gap-0.5',
      highlight ? 'bg-brand-400/5 border-brand-400/20' : 'bg-surface border-ink/[0.06]',
    )}>
      <p className="text-[11px] font-medium text-ink-faint">{label}</p>
      <p className={cn(
        'font-display text-[20px] font-semibold tabular-nums leading-tight',
        highlight ? 'text-brand-400' : 'text-ink',
      )}>
        {value}
      </p>
      {hint && (
        <p className="text-[10.5px] text-ink-faint truncate">{hint}</p>
      )}
    </div>
  )
}

function DayBarChart({ byDay, symbol }: { byDay: { day: DayWithPlaces; total: number }[]; symbol: string }) {
  const max = Math.max(...byDay.map(d => d.total), 1)
  return (
    <div className="flex items-end gap-1.5 h-[120px] pt-2">
      {byDay.map(({ day, total }) => {
        const heightPct = total > 0 ? (total / max) * 100 : 4
        const label = day.date
          ? new Date(day.date + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'short' })
          : `D${day.day_number}`
        const isMax = total > 0 && total === max
        return (
          <div key={day.id} className="flex-1 flex flex-col items-center gap-1.5 group min-w-0">
            <p className={cn(
              'text-[10px] font-semibold tabular-nums transition-opacity',
              total > 0 ? 'opacity-100' : 'opacity-0',
              isMax ? 'text-brand-400' : 'text-ink-muted',
            )}>
              {total > 0 ? fmt(total) : ''}
            </p>
            <div className="w-full flex-1 flex items-end">
              <div
                className={cn(
                  'w-full rounded-t-md transition-[background-color,height] duration-300',
                  total === 0 ? 'bg-ink/[0.05]'
                  : isMax ? 'bg-brand-400 group-hover:bg-brand-500'
                  : 'bg-ink/[0.18] group-hover:bg-ink/[0.30]',
                )}
                style={{ height: `${heightPct}%` }}
                title={`${label} · ${symbol} ${fmt(total)}`}
              />
            </div>
            <p className="text-[10px] text-ink-faint capitalize truncate w-full text-center">
              {label}
            </p>
          </div>
        )
      })}
    </div>
  )
}
