import AsyncStorage from '@react-native-async-storage/async-storage'
import { applyOutbox } from '@/lib/sync'
import type { Row, Snapshot } from '@/lib/sync'
import { cityOf } from '@/lib/create/cities'
import type { Draft } from '@/lib/create/draft'
import type { Recipe } from '@/lib/create/recipe'
import type { Pace } from '@/lib/create/types'
import { newId } from '@/lib/places/search'
import { deleteTripState, loadTripState, saveTripState } from './db'
import type { TripSummary } from './remote'
import { supabase } from './supabase'
import { DRAFT_PREFIX, configureDraft, flush, isDraftTrip, mutate, resetDrafts } from './tripStore'

// Viajes creados en el móvil sin cuenta. Se guardan como cualquier otro viaje
// (mismas filas que en el servidor, con ids ya definitivos) para que Hoy, la ficha
// y el mapa los abran sin saber que son locales; lo único distinto es que nadie
// los envía a ningún sitio hasta que el usuario entra con su cuenta.

const LIST_KEY = 'tabi.drafts.v1'

export type DraftMeta = TripSummary & { days: number; pace: Pace; createdAt: number }

// "Servidor" de cada borrador: su propio estado, en memoria, respaldado por lo guardado.
const servers = new Map<string, Snapshot>()
const serverOf = (tripId: string): Snapshot => {
  let s = servers.get(tripId)
  if (!s) {
    s = loadTripState(tripId)?.snapshot ?? { places: [], trip_days: [] }
    servers.set(tripId, s)
  }
  return s
}

let installed = false
export function installDraft() {
  if (installed) return
  installed = true
  configureDraft({
    seed: tripId => serverOf(tripId),
    // No hay a quién enviar: el cambio se da por hecho al momento.
    send: async op => {
      const tripId = [...servers.keys()].find(id => serverOf(id).places.some(r => r.id === op.rowId) || serverOf(id).trip_days.some(r => r.id === op.rowId))
        ?? (op.kind === 'insert' && typeof op.row.trip_id === 'string' ? op.row.trip_id : null)
      if (tripId) servers.set(tripId, applyOutbox(serverOf(tripId), [op]).view)
      return { ok: true }
    },
    pull: async tripId => {
      const s = serverOf(tripId)
      return { places: [...s.places], trip_days: [...s.trip_days] }
    },
  })
}

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

export async function listDrafts(): Promise<DraftMeta[]> {
  try {
    const raw = await AsyncStorage.getItem(LIST_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as DraftMeta[]) : []
  } catch {
    return []
  }
}

export async function getDraftMeta(tripId: string): Promise<DraftMeta | null> {
  return (await listDrafts()).find(d => d.id === tripId) ?? null
}

// Cierra la frase con punto para poder encadenar otra detrás.
const sentence = (text: string) => (/[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`)

// Filas de días y paradas de un borrador, con ids nuevos.
function buildRows(draft: Draft, tripId: string): { trip_days: Row[]; places: Row[] } {
  const total = draft.days.length
  const trip_days: Row[] = []
  const places: Row[] = []
  for (const day of draft.days) {
    const dayId = newId()
    const city = cityOf(day.city)
    trip_days.push({
      id: dayId, trip_id: tripId, day_number: day.number, total_days: total, date: day.date,
      title: day.title, city: city?.name ?? day.city, city_ja: city?.nameJa ?? null, day_start_min: null,
    })
    const rows: Row[] = day.stops.map(({ place, suggested }) => ({
      id: newId(), trip_id: tripId, trip_day_id: dayId,
      title: place.name, title_ja: place.nameJa, category: place.category,
      address: place.area, notes: [suggested ? (place.passing ? 'De paso, sugerido por Tabi.' : 'Sugerido por Tabi.') : null, place.why || null].filter(Boolean).join(' ') || null, lat: place.lat, lng: place.lng,
      google_place_id: place.googlePlaceId, photo_url: place.photoUrl,
      start_time: null, duration_min: null, visited_at: null,
    }))
    // Los platos van como paradas sin coordenadas: el primero tras la segunda
    // parada (hacia la hora de comer), los demás al final del día.
    const dishes: Row[] = day.eat.map(dish => ({
      id: newId(), trip_id: tripId, trip_day_id: dayId,
      title: `Probar: ${dish.name}`, title_ja: dish.nameJa, category: 'food',
      address: null, notes: `Plato típico de ${city?.name ?? day.city}. ${sentence(dish.why)} Sin sitio fijo: elige dónde comerlo cerca de tu ruta.`,
      lat: null, lng: null, google_place_id: null, photo_url: dish.photoUrl,
      start_time: null, duration_min: null, visited_at: null,
    }))
    if (dishes.length > 0) rows.splice(2, 0, dishes[0])
    rows.push(...dishes.slice(1))
    rows.forEach((row, i) => places.push({ ...row, sort_order: i }))
  }
  return { trip_days, places }
}

const titleOf = (draft: Draft) => {
  // Todas las ciudades del viaje, también las excursiones de un día
  const names = draft.cityDays.map(c => cityOf(c.city)?.name ?? c.city)
  return names.length === 0 ? 'Japón' : names.length <= 3 ? names.join(' · ') : `Japón · ${names.length} ciudades`
}
const coverOf = (draft: Draft) => draft.days.flatMap(d => d.stops).map(s => s.place.photoUrl).find(Boolean) ?? null
const endOf = (startDate: string | null, total: number) => (startDate && total > 0 ? addDays(startDate, total - 1) : null)

// ── Receta: lo que el usuario respondió y los cambios hechos al borrador ────
// Vive solo en este móvil, por id de viaje sin prefijo: así sigue valiendo
// cuando el borrador se sube a la cuenta.

const bareId = (tripId: string) => (isDraftTrip(tripId) ? tripId.slice(DRAFT_PREFIX.length) : tripId)
const recipeKey = (tripId: string) => `tabi.recipe.v1.${bareId(tripId)}`

export type StoredRecipe = { recipe: Recipe; signature: string }

// Huella del itinerario: qué paradas hay en cada día y en qué orden. Si cambia
// respecto a la guardada con la receta, es que el viaje se tocó a mano.
export function tripSignature(snapshot: Snapshot): string {
  const days = [...snapshot.trip_days].sort((a, b) => Number(a.day_number) - Number(b.day_number))
  return JSON.stringify(days.map(d => snapshot.places
    .filter(p => p.trip_day_id === d.id)
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    .map(p => String(p.title))))
}

export async function saveRecipe(tripId: string, recipe: Recipe, signature: string): Promise<void> {
  try { await AsyncStorage.setItem(recipeKey(tripId), JSON.stringify({ recipe, signature })) } catch { /* sin receta no se podrá replanificar */ }
}

export async function loadRecipe(tripId: string): Promise<StoredRecipe | null> {
  try {
    const raw = await AsyncStorage.getItem(recipeKey(tripId))
    const parsed = raw ? JSON.parse(raw) as StoredRecipe : null
    return parsed && parsed.recipe && parsed.recipe.v === 1 && Array.isArray(parsed.recipe.changes) ? parsed : null
  } catch {
    return null
  }
}

export async function removeRecipe(tripId: string): Promise<void> {
  try { await AsyncStorage.removeItem(recipeKey(tripId)) } catch { /* se queda huérfana, no molesta */ }
}

// Guarda el borrador como viaje local y devuelve su id para abrirlo.
export async function createDraftTrip(draft: Draft, input: { pace: Pace; startDate: string | null; recipe?: Recipe }): Promise<string> {
  installDraft()
  // El id lleva ya el identificador definitivo: al subirlo solo se quita el prefijo.
  const tripId = `${DRAFT_PREFIX}${newId()}`
  const total = draft.days.length

  const snapshot: Snapshot = buildRows(draft, tripId)
  servers.set(tripId, snapshot)
  saveTripState(tripId, { snapshot, outbox: [], dead: [], fetchedAt: Date.now() })
  resetDrafts()
  if (input.recipe) await saveRecipe(tripId, input.recipe, tripSignature(snapshot))

  const meta: DraftMeta = {
    id: tripId,
    title: titleOf(draft),
    start_date: input.startDate,
    end_date: endOf(input.startDate, total),
    cover_url: coverOf(draft),
    days: total,
    pace: input.pace,
    createdAt: Date.now(),
  }
  try {
    await AsyncStorage.setItem(LIST_KEY, JSON.stringify([meta, ...(await listDrafts())]))
  } catch { /* el viaje queda guardado aunque no salga en la lista */ }
  return tripId
}

// Columnas que existen en el servidor: un viaje ya subido no admite las de más.
const DAY_COLUMNS = ['id', 'trip_id', 'day_number', 'date', 'title'] as const
const pickColumns = (row: Row, columns: readonly string[]): Row => {
  const out: Row = { id: row.id }
  for (const c of columns) out[c] = row[c] ?? null
  return out
}

// Rehace el itinerario de un viaje ya guardado a partir del borrador. Va por la
// cola de cambios de siempre, así vale igual para un borrador local y para un
// viaje subido. Los días se reutilizan por orden y las paradas que siguen en el
// plan conservan su fila (y con ella notas, gastos y comentarios); el resto de
// lo hecho a mano se pierde.
export async function replanTrip(tripId: string, current: Snapshot, draft: Draft, input: { pace: Pace; startDate: string | null; recipe: Recipe }): Promise<void> {
  const local = isDraftTrip(tripId)
  if (local) installDraft()
  const fresh = buildRows(draft, tripId)
  const oldDays = [...current.trip_days].sort((a, b) => Number(a.day_number) - Number(b.day_number))

  const dayId = new Map<string, string>()
  fresh.trip_days.forEach((day, i) => {
    const old = oldDays[i]
    if (old) {
      dayId.set(day.id, old.id)
      const patch: Record<string, unknown> = { date: day.date, title: day.title }
      if (local) Object.assign(patch, { total_days: day.total_days, city: day.city, city_ja: day.city_ja })
      mutate(tripId, { table: 'trip_days', rowId: old.id, kind: 'update', patch })
    } else {
      dayId.set(day.id, day.id)
      mutate(tripId, { table: 'trip_days', rowId: day.id, kind: 'insert', row: local ? day : pickColumns(day, DAY_COLUMNS) })
    }
  })

  const keyOf = (row: Row) => String(row.google_place_id || row.title)
  const pool = new Map<string, Row[]>()
  for (const p of current.places) {
    const list = pool.get(keyOf(p)) ?? []
    list.push(p)
    pool.set(keyOf(p), list)
  }
  for (const place of fresh.places) {
    const target = dayId.get(String(place.trip_day_id)) ?? null
    const old = pool.get(keyOf(place))?.shift()
    if (old) {
      mutate(tripId, { table: 'places', rowId: old.id, kind: 'update', patch: { trip_day_id: target, sort_order: place.sort_order } })
    } else {
      const row = { ...place, trip_day_id: target }
      mutate(tripId, { table: 'places', rowId: row.id, kind: 'insert', row: local ? row : { ...pickColumns(row, PLACE_COLUMNS), trip_id: tripId } })
    }
  }
  pool.forEach(list => list.forEach(old => mutate(tripId, { table: 'places', rowId: old.id, kind: 'delete' })))
  for (const old of oldDays.slice(fresh.trip_days.length)) mutate(tripId, { table: 'trip_days', rowId: old.id, kind: 'delete' })

  // La huella se calcula con lo que debe quedar, no con lo que haya llegado ya.
  await saveRecipe(tripId, input.recipe, tripSignature(fresh))
  const total = draft.days.length
  if (local) {
    try {
      const list = await listDrafts()
      await AsyncStorage.setItem(LIST_KEY, JSON.stringify(list.map(d => d.id !== tripId ? d : {
        ...d, title: titleOf(draft), start_date: input.startDate, end_date: endOf(input.startDate, total), cover_url: coverOf(draft), days: total, pace: input.pace,
      })))
    } catch { /* la lista se queda con los datos anteriores */ }
  } else if (supabase && input.startDate) {
    // Las fechas del viaje, si se conocen; sin red se quedan las de antes.
    try { await supabase.from('trips').update({ start_date: input.startDate, end_date: endOf(input.startDate, total) }).eq('id', tripId) } catch { /* sin red */ }
  }
  void flush(tripId)
}

// Elimina un borrador de este móvil. No está en ningún otro sitio: no se recupera.
export async function deleteDraft(tripId: string): Promise<void> {
  servers.delete(tripId)
  deleteTripState(tripId)
  resetDrafts()
  await removeRecipe(tripId)
  try {
    await AsyncStorage.setItem(LIST_KEY, JSON.stringify((await listDrafts()).filter(d => d.id !== tripId)))
  } catch { /* se queda en la lista; al abrirlo saldrá vacío */ }
}

// ── Subida al entrar con cuenta ──────────────────────────────────────────────

const PLACE_COLUMNS = [
  'id', 'trip_day_id', 'sort_order', 'title', 'category', 'address', 'notes', 'lat', 'lng',
  'google_place_id', 'photo_url', 'start_time', 'duration_min', 'duration_source', 'visited_at',
] as const

let uploading: Promise<number> | null = null

// Sube los borradores hechos sin cuenta como viajes del usuario que acaba de
// entrar y los quita de la lista local. Devuelve cuántos subió. Cada paso es un
// "guardar o actualizar" con ids fijos, así que repetirlo tras un corte no duplica
// nada; un borrador solo se da por subido cuando han entrado viaje, días y paradas.
export function uploadDrafts(): Promise<number> {
  uploading ??= (async () => {
    if (!supabase) return 0
    const drafts = await listDrafts()
    if (drafts.length === 0) return 0
    let userId: string | undefined
    try { userId = (await supabase.auth.getSession()).data.session?.user.id } catch { /* sin sesión */ }
    if (!userId) return 0

    const done: string[] = []
    for (const meta of drafts) {
      const snapshot = loadTripState(meta.id)?.snapshot
      if (!snapshot) { done.push(meta.id); continue } // sin datos que subir: se limpia de la lista
      const id = meta.id.slice(DRAFT_PREFIX.length)
      try {
        const trip = await supabase.from('trips').upsert({
          id, owner_id: userId, title: meta.title, start_date: meta.start_date, end_date: meta.end_date, cover_url: meta.cover_url ?? null,
        }, { onConflict: 'id' })
        if (trip.error) continue
        const days = snapshot.trip_days.map(d => ({ id: d.id, trip_id: id, day_number: d.day_number, date: d.date ?? null, title: d.title ?? null }))
        if (days.length > 0 && (await supabase.from('trip_days').upsert(days, { onConflict: 'id' })).error) continue
        const places = snapshot.places.map(p => {
          const row: Record<string, unknown> = { trip_id: id }
          for (const c of PLACE_COLUMNS) row[c] = p[c] ?? null
          // "Visitado" sin cuenta no tiene autor; ahora es de quien sube el viaje.
          if (row.visited_at != null) row.visited_by = userId
          return row
        })
        if (places.length > 0 && (await supabase.from('places').upsert(places, { onConflict: 'id' })).error) continue
        // Puntos de guía: la marca va aparte porque su columna puede no existir aún (065).
        // Si falla, llegan como paradas de 0 minutos y el borrador se da igualmente por subido.
        const vias = snapshot.places.filter(p => p.is_via === true).map(p => String(p.id))
        if (vias.length > 0) await supabase.from('places').update({ is_via: true }).in('id', vias)
        done.push(meta.id)
      } catch { /* sin red: se reintenta la próxima vez */ }
    }

    if (done.length > 0) {
      try {
        await AsyncStorage.setItem(LIST_KEY, JSON.stringify((await listDrafts()).filter(d => !done.includes(d.id))))
      } catch { /* se reintentará; subir otra vez no duplica */ }
    }
    return done.filter(id => drafts.some(d => d.id === id)).length
  })().finally(() => { uploading = null })
  return uploading
}
