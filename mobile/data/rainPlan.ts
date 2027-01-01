import { useEffect, useSyncExternalStore } from 'react'
import { dayBase } from '@/lib/itinerary/base'
import { fixedStopIds } from '@/lib/itinerary/fixed'
import type { Snapshot } from '@/lib/sync'
import { proposeDaySwap } from '@/lib/weather/daySwap'
import type { SwapDay } from '@/lib/weather/daySwap'
import { centroid, isRainyAt, rainLabel, rainWindows } from '@/lib/weather/hourly'
import type { DayWeather, RainWindow } from '@/lib/weather/hourly'
import { proposeReplan } from '@/lib/weather/replan'
import type { Replan } from '@/lib/weather/replan'
import { dayBands, fitsAtTime } from '@/lib/places/card'
import type { DayBand, PlaceCard } from '@/lib/places/card'
import type { VisitHours } from '@/lib/places/guide'
import { prefetchCards, useCards } from './cards'
import { allFiles } from './docs'
import type { TripDocs } from './docs'
import { useSettings, useVisitHours } from './guides'
import { notifyGroup } from './live'
import { localDateString, routeOfDay, selectAllStops, withVias } from './places'
import type { Day, Stop } from './places'
import { mutate } from './tripStore'
import { prefetchWeather, useDayWeather, useWeathers, weatherKey } from './weather'

// Lluvia en un día del viaje y las dos salidas que se proponen: cambiar el orden
// (lo de fuera a horas secas) o cambiar el día entero por otro seco. Lo comparten
// Hoy y el mapa, y lo aplicado se puede deshacer desde cualquiera de los dos.

type Patch = { table: 'places' | 'trip_days'; rowId: string; patch: Record<string, unknown> }
export type RainUndo = { text: string; back: Patch[] }

// Estado pequeño compartido entre pantallas: lo último aplicado (por viaje) y,
// solo en desarrollo, la lluvia inventada para poder probar.
const undoByTrip = new Map<string, RainUndo>()
// Propuesta que se está mirando en el mapa antes de aplicarla (por viaje).
export type RainOption = 'replan' | 'swap'
const previewByTrip = new Map<string, RainOption>()
let fakeRain = false
const listeners = new Set<() => void>()
const emit = () => { for (const l of listeners) l() }
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export function setRainPreview(tripId: string, option: RainOption | null) {
  if (option) previewByTrip.set(tripId, option)
  else previewByTrip.delete(tripId)
  emit()
}

export function setFakeRain(on: boolean) {
  fakeRain = on
  emit()
}

function fakeWeather(date: string): DayWeather {
  return {
    date, tempMax: 16, tempMin: 9, code: 61, rainProbMax: 90, fetchedAt: new Date().toISOString(),
    hours: Array.from({ length: 24 }, (_, hour) => ({ hour, temp: 13, rainProb: hour >= 11 && hour < 18 ? 90 : 5, code: hour >= 11 && hour < 18 ? 61 : 2 })),
  }
}

const minOf = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + m
}
const weekdayOf = (date: string | null) => (date ? new Date(`${date}T12:00:00`).getDay() : null)
const DEFAULT_STAY_MIN = 45

// Franjas en que se puede visitar la parada ese día de la semana, por orden: lo
// puesto a mano, la franja real según la guía y el horario de Google. null = no se
// sabe o abre siempre; [] = ese día no abre.
function bandsOf(s: Stop, weekday: number | null, cards: Record<string, PlaceCard>, guideHours: Record<string, VisitHours>): DayBand[] | null {
  if (s.category === 'hotel' || s.category === 'transport') return null
  if (s.openMin != null && s.closeMin != null) return [{ openMin: s.openMin, closeMin: s.closeMin }]
  const gh = s.googlePlaceId ? guideHours[s.googlePlaceId] : undefined
  if (gh) return [{ openMin: minOf(gh.opens), closeMin: minOf(gh.closes) }]
  const card = s.googlePlaceId ? cards[s.googlePlaceId] : undefined
  if (!card || weekday == null) return null
  const bands = dayBands(card, weekday)
  return bands === 'always' ? null : bands
}

export type RainPlan = {
  weather: DayWeather | null
  label: string | null // 'LLUVIA 13–18'
  windows: RainWindow[]
  rainyStops: Stop[]
  replan: Replan | null
  swapDay: SwapDay | null
  applyReplan: () => void
  applySwap: () => void
  // Lo que se está mirando en el mapa y cómo quedarían las paradas del día con ello.
  preview: RainOption | null
  proposal: Stop[] | null
  proposalWet: string[] // ids que seguirían bajo la lluvia con la propuesta
  undo: RainUndo | null
  undoLast: () => void
  dismissUndo: () => void
  fake: boolean
}

// `places` son las paradas del día con la hora que se enseña (fija o calculada);
// `rawPlaces`, las mismas tal como están guardadas.
export function useRainPlan(opts: {
  tripId: string
  isDemo: boolean
  day: Day | undefined
  days: Day[]
  view: Snapshot
  places: Stop[]
  rawPlaces: Stop[]
  docs: TripDocs | null | undefined
  // Minutos que se piensa estar en cada parada del día (por id).
  stay?: Record<string, number>
}): RainPlan {
  const { tripId, isDemo, day, days, view, places, rawPlaces, docs, stay = {} } = opts
  const fake = useSyncExternalStore(subscribe, () => fakeRain) && __DEV__
  const undo = useSyncExternalStore(subscribe, () => undoByTrip.get(tripId) ?? null)
  const asked = useSyncExternalStore(subscribe, () => previewByTrip.get(tripId) ?? null)

  // Clima del día en el punto medio de sus paradas; se guarda para verlo sin cobertura.
  const point = isDemo ? null : centroid(places)
  const wKey = weatherKey(day?.date ?? null, point)
  const real = useDayWeather(wKey)
  useEffect(() => {
    if (wKey) void prefetchWeather([{ date: day?.date ?? null, point }])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wKey])
  const weather = fake && day?.date && !isDemo ? fakeWeather(day.date) : real
  // Una estación o el hotel son puntos de paso, no visitas: ni se mojan ni se mueven.
  const isAnchor = (s: Stop) => s.category === 'transport' || s.category === 'hotel'
  const rainyStops = weather ? places.filter(pl => !pl.visited && !isAnchor(pl) && isRainyAt(weather, pl.time)) : []

  // interior/exterior sale de la guía de cada lugar; sin guía, no se sabe.
  const settings = useSettings(places.map(pl => pl.googlePlaceId ?? '').filter(Boolean))
  const settingOf = (s: Stop) => (s.googlePlaceId ? settings[s.googlePlaceId] ?? null : null)
  // Las paradas con entrada, reserva u hora fija no se mueven solas.
  const bookings = docs?.bookings ?? []
  const fileStopIds = new Set(allFiles(docs ?? null).filter(f => f.parentType === 'place' && f.parentId).map(f => f.parentId as string))
  const fixedIds = fixedStopIds(rawPlaces, day?.date ?? null, bookings, fileStopIds)
  // Horarios: una parada no se propone a una hora (o en un día) en que está cerrada.
  const dayIds = isDemo ? [] : places.map(pl => pl.googlePlaceId)
  const cards = useCards(dayIds)
  const guideHours = useVisitHours(dayIds)
  const weekday = weekdayOf(day?.date ?? null)
  const fits = (pl: Stop, wd: number | null, time: string) =>
    fitsAtTime(bandsOf(pl, wd, cards, guideHours), time, stay[pl.id] ?? DEFAULT_STAY_MIN)
  // El hotel cuenta en el recorrido como salida y vuelta: un orden que aleja la
  // primera o la última parada del hotel también alarga el día.
  const stayAt = dayBase(bookings.filter(b => b.kind === 'stay'), day?.date ?? null)
  const hotelEnds = ([['base-start', stayAt.start, -1e9], ['base-end', stayAt.end, 1e9]] as const).flatMap(([id, p, sortOrder]) =>
    (p ? [{ id, title: p.title, time: '--:--', visited: false, setting: null, sortOrder, anchor: true, lat: p.lat, lng: p.lng }] : []))
  const replan = weather && rainyStops.length > 0
    ? proposeReplan([...places.map(pl => ({
      id: pl.id, title: pl.title, time: pl.time, visited: pl.visited, sortOrder: pl.sortOrder,
      fixed: fixedIds.has(pl.id) || pl.pinned, anchor: isAnchor(pl), setting: settingOf(pl), lat: pl.lat, lng: pl.lng,
      fitsAt: (time: string) => fits(pl, weekday, time),
    })), ...hotelEnds], weather)
    : null

  // Cambiar el día entero por otro seco de la misma zona. Un día con algo
  // comprometido (entrada, reserva, hora fija, parada hecha) no se toca.
  const today = localDateString()
  const allStops = selectAllStops(view)
  const dayLocked = (d: Day, stops: Stop[]) => stops.some(s => s.pinned || s.visited || fileStopIds.has(s.id))
    || bookings.some(b => b.kind !== 'other' && d.date != null && (b.date === d.date || b.endDate === d.date))
  const wetOutdoor = rainyStops.filter(s => settingOf(s) !== 'interior').length
  const pool = isDemo || !day || wetOutdoor === 0 ? [] : days
    .filter(d => d.id !== day.id && d.date != null && d.date >= today)
    .map(d => {
      const stops = allStops.filter(s => s.dayId === d.id)
      const center = centroid(stops)
      return { d, stops, center, key: weatherKey(d.date, center) }
    })
  const poolWeather = useWeathers(pool.map(x => x.key))
  const poolSettings = useSettings(pool.flatMap(x => x.stops.map(s => s.googlePlaceId ?? '')).filter(Boolean))
  const poolIds = pool.flatMap(x => x.stops.map(s => s.googlePlaceId))
  const poolCards = useCards(poolIds)
  const poolGuideHours = useVisitHours(poolIds)
  // Al cambiar de día cambia el día de la semana: un museo que cierra los lunes no
  // puede acabar en lunes. Lo que ya no encajaba en su propio día no cuenta.
  const clashWith = (x: { d: Day; stops: Stop[] }) => {
    const wd = weekdayOf(x.d.date)
    const mine = places.some(pl => !pl.visited && fits(pl, weekday, pl.time) && !fits(pl, wd, pl.time))
    const theirs = x.stops.some(s => {
      const there = bandsOf(s, weekday, poolCards, poolGuideHours)
      const here = bandsOf(s, wd, poolCards, poolGuideHours)
      return there != null && there.length === 0 && !(here != null && here.length === 0)
    })
    return mine || theirs
  }
  const poolSig = pool.map(x => x.key ?? '').join(';')
  useEffect(() => {
    if (pool.length > 0) {
      void prefetchWeather(pool.map(x => ({ date: x.d.date, point: x.center })))
      void prefetchCards(poolIds.filter((id): id is string => !!id))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolSig])
  const swapDay = day && pool.length > 0
    ? proposeDaySwap(
      { id: day.id, number: day.number, date: day.date, locked: dayLocked(day, rawPlaces), center: point, outdoor: 0, rainy: true },
      wetOutdoor,
      pool.map(x => {
        const w = x.key ? poolWeather[x.key] : undefined
        return {
          id: x.d.id, number: x.d.number, date: x.d.date, locked: dayLocked(x.d, x.stops), hoursClash: clashWith(x), center: x.center,
          outdoor: x.stops.filter(s => s.googlePlaceId != null && poolSettings[s.googlePlaceId] === 'exterior').length,
          rainy: fake ? false : w ? rainWindows(w).length > 0 : null,
        }
      }),
      today,
    )
    : null

  // Aplica los cambios y guarda cómo estaba cada cosa para poder deshacer.
  const run = (text: string, forward: Patch[], back: Patch[]) => {
    for (const p of forward) mutate(tripId, { table: p.table, rowId: p.rowId, kind: 'update', patch: p.patch })
    undoByTrip.set(tripId, { text, back })
    previewByTrip.delete(tripId)
    emit()
    if (!isDemo) notifyGroup(tripId, 'plan')
  }

  const applyReplan = () => {
    if (!replan) return
    // Solo cambia el orden: las horas son calculadas y se recolocan solas.
    const route = routeOfDay(view, day?.id ?? null)
    const before = new Map(route.map(s => [s.id, s.sortOrder]))
    let changes: { id: string; sortOrder: number }[] = replan.changes
    // Con puntos de guía se renumera el recorrido entero, sin moverlos de su hueco.
    if (route.some(s => s.via)) {
      const next = new Map(replan.changes.map(c => [c.id, c.sortOrder]))
      const order = [...rawPlaces].sort((a, b) => (next.get(a.id) ?? a.sortOrder) - (next.get(b.id) ?? b.sortOrder))
      changes = withVias(order, route)
        .map((s, k) => ({ id: s.id, sortOrder: k }))
        .filter(c => before.get(c.id) !== c.sortOrder)
    }
    run(
      'ORDEN CAMBIADO POR LA LLUVIA',
      changes.map(c => ({ table: 'places', rowId: c.id, patch: { sort_order: c.sortOrder } })),
      changes.map(c => ({ table: 'places', rowId: c.id, patch: { sort_order: before.get(c.id) ?? 0 } })),
    )
  }

  const applySwap = () => {
    if (!day || !swapDay) return
    const other = days.find(d => d.id === swapDay.id)
    // Los puntos de guía viajan con su día.
    const mine = routeOfDay(view, day.id)
    const there = routeOfDay(view, swapDay.id)
    // Las paradas cambian de día conservando su orden; las fechas no se mueven.
    const forward: Patch[] = [
      ...mine.map((s): Patch => ({ table: 'places', rowId: s.id, patch: { trip_day_id: swapDay.id } })),
      ...there.map((s): Patch => ({ table: 'places', rowId: s.id, patch: { trip_day_id: day.id } })),
    ]
    const back: Patch[] = [
      ...mine.map((s): Patch => ({ table: 'places', rowId: s.id, patch: { trip_day_id: day.id } })),
      ...there.map((s): Patch => ({ table: 'places', rowId: s.id, patch: { trip_day_id: swapDay.id } })),
    ]
    // El título describe lo que se hace ese día, así que viaja con las paradas.
    if (other && other.title !== day.title) {
      forward.push({ table: 'trip_days', rowId: day.id, patch: { title: other.title } }, { table: 'trip_days', rowId: other.id, patch: { title: day.title } })
      back.push({ table: 'trip_days', rowId: day.id, patch: { title: day.title } }, { table: 'trip_days', rowId: other.id, patch: { title: other.title } })
    }
    const pad = (n: number) => String(n).padStart(2, '0')
    run(`DÍAS ${pad(Math.min(day.number, swapDay.number))} Y ${pad(Math.max(day.number, swapDay.number))} CAMBIADOS`, forward, back)
  }

  const dismissUndo = () => {
    if (undoByTrip.delete(tripId)) emit()
  }
  const undoLast = () => {
    const last = undoByTrip.get(tripId)
    if (!last) return
    for (const p of last.back) mutate(tripId, { table: p.table, rowId: p.rowId, kind: 'update', patch: p.patch })
    dismissUndo()
    if (!isDemo) notifyGroup(tripId, 'plan')
  }

  // Vista previa: las paradas del día tal como quedarían. Si la opción ya no existe, no hay.
  const preview: RainOption | null = asked === 'replan' && replan ? 'replan' : asked === 'swap' && swapDay ? 'swap' : null
  let proposal: Stop[] | null = null
  let proposalWet: string[] = []
  if (preview === 'replan' && replan) {
    const moved = new Map(replan.changes.map(c => [c.id, c]))
    proposal = places
      .map(pl => {
        const c = moved.get(pl.id)
        return c ? { ...pl, time: c.toTime, sortOrder: c.sortOrder } : pl
      })
      .sort((a, b) => a.sortOrder - b.sortOrder)
    proposalWet = [...replan.stillWet, ...replan.fixedWet]
  } else if (preview === 'swap' && swapDay) {
    proposal = allStops.filter(s => s.dayId === swapDay.id)
  }

  return {
    preview, proposal, proposalWet,
    weather,
    label: weather ? rainLabel(weather) : null,
    windows: weather ? rainWindows(weather) : [],
    rainyStops, replan, swapDay, applyReplan, applySwap, undo, undoLast, dismissUndo, fake,
  }
}
