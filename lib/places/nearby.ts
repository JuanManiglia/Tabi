// «Qué hay cerca»: puntos de interés de OpenStreetMap (API Overpass) alrededor
// de la zona del mapa, y la geometría para colocarlos en la ruta del día.
// Módulo PURO: sin red, sin React.

export type LatLng = { lat: number; lng: number }
export type Box = { south: number; west: number; north: number; east: number }
export type PoiGroup = 'food' | 'temple' | 'shop' | 'view' | 'culture'

export type Poi = {
  id: string
  name: string
  nameJa: string | null
  lat: number
  lng: number
  group: PoiGroup | null // null: icono propio del mapa, sin clasificar
  label: string          // 'RESTAURANTE'
  category: 'food' | 'shopping' | 'attraction' | 'nature' | 'custom' // columna places.category
  cuisine: string | null     // 'RAMEN'
  hours: string | null       // '9:30–16:30', solo horarios sencillos
  commonsFile: string | null // 'File:Nombre.jpg' de Wikimedia Commons
  wikidata: string | null    // 'Q123'
}

export const MAX_SIDE_M = 4000
export const MAX_SHOWN = 60
// Margen para dar por bueno el lugar de Google al buscarlo por su nombre.
export const SAME_PLACE_M = 150
const M_PER_DEG = 111320

const FOOD_AMENITY: Record<string, string> = {
  restaurant: 'RESTAURANTE', cafe: 'CAFÉ', fast_food: 'COMIDA RÁPIDA', izakaya: 'IZAKAYA', bar: 'BAR', pub: 'PUB',
  food_court: 'ZONA DE COMIDAS', ice_cream: 'HELADERÍA', biergarten: 'CERVECERÍA',
}
const FOOD_SHOP: Record<string, string> = {
  bakery: 'PANADERÍA', confectionery: 'DULCES', pastry: 'PASTELERÍA', tea: 'TÉ', deli: 'COMIDA PREPARADA', seafood: 'PESCADERÍA',
}
const SHOP: Record<string, string> = {
  gift: 'REGALOS', souvenir: 'RECUERDOS', craft: 'ARTESANÍA', pottery: 'CERÁMICA', books: 'LIBRERÍA', stationery: 'PAPELERÍA',
  department_store: 'GRANDES ALMACENES', mall: 'CENTRO COMERCIAL', variety_store: 'BAZAR', antiques: 'ANTIGÜEDADES', art: 'ARTE',
  anime: 'ANIME', toys: 'JUGUETES', games: 'JUEGOS', video_games: 'VIDEOJUEGOS', music: 'MÚSICA', collector: 'COLECCIONISMO',
  second_hand: 'SEGUNDA MANO',
}
const CULTURE_TOURISM: Record<string, string> = { museum: 'MUSEO', attraction: 'ATRACCIÓN', gallery: 'GALERÍA', artwork: 'OBRA DE ARTE' }
const HISTORIC: Record<string, string> = { castle: 'CASTILLO', monument: 'MONUMENTO', memorial: 'MONUMENTO', ruins: 'RUINAS' }
const TEMPLE_HISTORIC: Record<string, string> = { shrine: 'SANTUARIO', wayside_shrine: 'SANTUARIO', temple: 'TEMPLO' }
const RELIGION: Record<string, string> = { shinto: 'SANTUARIO', buddhist: 'TEMPLO', christian: 'IGLESIA', muslim: 'MEZQUITA' }

// Caja visible del mapa a partir de sus esquinas noreste y suroeste.
export function boxFromCorners(northEast: { latitude: number; longitude: number }, southWest: { latitude: number; longitude: number }): Box {
  return { south: southWest.latitude, west: southWest.longitude, north: northEast.latitude, east: northEast.longitude }
}

export function boxSizeM(box: Box): { width: number; height: number } {
  const mid = ((box.south + box.north) / 2) * (Math.PI / 180)
  return { width: Math.abs(box.east - box.west) * M_PER_DEG * Math.cos(mid), height: Math.abs(box.north - box.south) * M_PER_DEG }
}

export function boxTooBig(box: Box): boolean {
  const s = boxSizeM(box)
  return s.width > MAX_SIDE_M || s.height > MAX_SIDE_M
}

// Se redondea hacia fuera (rejilla de 0,005°, unos 500 m): mover un poco el mapa
// reutiliza lo ya descargado.
export function roundBox(box: Box): Box {
  const STEP = 200
  const down = (v: number) => Math.floor(v * STEP) / STEP
  const up = (v: number) => Math.ceil(v * STEP) / STEP
  return { south: down(box.south), west: down(box.west), north: up(box.north), east: up(box.east) }
}

export const boxKey = (box: Box) => [box.south, box.west, box.north, box.east].map(v => v.toFixed(3)).join(',')

const anyOf = (table: Record<string, string>) => `~"^(${Object.keys(table).join('|')})$"`

// Un conjunto por grupo, cada uno con su tope: así los restaurantes de un barrio
// denso no dejan fuera a los templos.
export function buildQuery(box: Box): string {
  const groups = [
    [`["amenity"${anyOf(FOOD_AMENITY)}]`, `["shop"${anyOf(FOOD_SHOP)}]`],
    ['["amenity"="place_of_worship"]', `["historic"${anyOf(TEMPLE_HISTORIC)}]`],
    [`["shop"${anyOf(SHOP)}]`],
    ['["tourism"="viewpoint"]', '["leisure"~"^(park|garden)$"]'],
    [`["tourism"${anyOf(CULTURE_TOURISM)}]`, '["historic"]'],
  ]
  const bbox = [box.south, box.west, box.north, box.east].map(v => v.toFixed(5)).join(',')
  const sets = groups.map(filters => `(${filters.map(f => `nwr["name"]${f};`).join('')});out center ${MAX_SHOWN};`)
  return `[out:json][timeout:15][bbox:${bbox}];${sets.join('')}`
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

type Kind = Pick<Poi, 'group' | 'label' | 'category'>

export function classify(tags: Record<string, unknown>): Kind | null {
  const amenity = str(tags.amenity) ?? ''
  const shop = str(tags.shop) ?? ''
  const tourism = str(tags.tourism) ?? ''
  const leisure = str(tags.leisure) ?? ''
  const historic = str(tags.historic)
  if (FOOD_AMENITY[amenity]) return { group: 'food', label: FOOD_AMENITY[amenity], category: 'food' }
  if (amenity === 'place_of_worship') return { group: 'temple', label: RELIGION[str(tags.religion) ?? ''] ?? 'LUGAR DE CULTO', category: 'attraction' }
  if (historic && TEMPLE_HISTORIC[historic]) return { group: 'temple', label: TEMPLE_HISTORIC[historic], category: 'attraction' }
  if (FOOD_SHOP[shop]) return { group: 'food', label: FOOD_SHOP[shop], category: 'food' }
  if (SHOP[shop]) return { group: 'shop', label: SHOP[shop], category: 'shopping' }
  if (tourism === 'viewpoint') return { group: 'view', label: 'MIRADOR', category: 'attraction' }
  if (leisure === 'park' || leisure === 'garden') return { group: 'view', label: leisure === 'park' ? 'PARQUE' : 'JARDÍN', category: 'nature' }
  if (CULTURE_TOURISM[tourism]) return { group: 'culture', label: CULTURE_TOURISM[tourism], category: 'attraction' }
  if (historic) return { group: 'culture', label: HISTORIC[historic] ?? 'LUGAR HISTÓRICO', category: 'attraction' }
  return null
}

const CUISINE: Record<string, string> = {
  japanese: 'JAPONESA', ramen: 'RAMEN', sushi: 'SUSHI', noodle: 'FIDEOS', udon: 'UDON', soba: 'SOBA', yakitori: 'YAKITORI',
  yakiniku: 'YAKINIKU', tempura: 'TEMPURA', tonkatsu: 'TONKATSU', okonomiyaki: 'OKONOMIYAKI', takoyaki: 'TAKOYAKI', curry: 'CURRY',
  coffee_shop: 'CAFÉ', cake: 'PASTELES', ice_cream: 'HELADOS', burger: 'HAMBURGUESAS', pizza: 'PIZZA', italian: 'ITALIANA',
  chinese: 'CHINA', korean: 'COREANA', indian: 'INDIA', french: 'FRANCESA', seafood: 'MARISCO', bakery: 'PANADERÍA', tea: 'TÉ',
  sweets: 'DULCES', dessert: 'DULCES', izakaya: 'IZAKAYA', kaiseki: 'KAISEKI', unagi: 'ANGUILA', gyoza: 'GYOZA',
}

// Etiqueta `cuisine`: se toma el primer valor.
export function cuisineLabel(raw: unknown): string | null {
  const first = (str(raw) ?? '').split(';')[0].trim()
  if (!first) return null
  const key = first.toLowerCase()
  return Object.prototype.hasOwnProperty.call(CUISINE, key) ? CUISINE[key] : first.replace(/_/g, ' ').toUpperCase()
}

// Etiqueta `opening_hours`: solo los casos evidentes; ante la duda, nada.
export function simpleHours(raw: unknown): string | null {
  const text = str(raw)
  if (text === '24/7') return '24 H'
  const m = text ? /^(?:Mo-Su\s+)?(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(text) : null
  if (!m || Number(m[1]) > 24 || Number(m[3]) > 24 || Number(m[2]) > 59 || Number(m[4]) > 59) return null
  return `${Number(m[1])}:${m[2]}–${Number(m[3])}:${m[4]}`
}

// Foto en Wikimedia Commons enlazada desde el propio objeto del mapa.
function commonsFileOf(tags: Record<string, unknown>): string | null {
  const commons = str(tags.wikimedia_commons)
  if (commons && commons.indexOf('File:') === 0) return commons
  const image = str(tags.image)
  if (!image) return null
  if (image.indexOf('File:') === 0) return image
  const m = /^https:\/\/commons\.wikimedia\.org\/wiki\/(File:[^?#]+)/.exec(image)
  if (!m) return null
  try {
    return decodeURIComponent(m[1])
  } catch {
    return null
  }
}

// Respuesta de Overpass → puntos. Tolerante: descarta lo que no tenga nombre,
// posición o tipo reconocido.
export function parsePois(json: unknown): Poi[] {
  const elements = isObj(json) && Array.isArray(json.elements) ? json.elements : []
  const seen: Record<string, true> = {}
  const out: Poi[] = []
  for (const e of elements) {
    if (!isObj(e) || !isObj(e.tags)) continue
    const tags = e.tags
    const center = isObj(e.center) ? e.center : e
    const lat = num(center.lat)
    const lng = num(center.lon)
    const local = str(tags.name)
    const name = str(tags['name:es']) ?? str(tags['name:en']) ?? local
    const kind = classify(tags)
    if (lat == null || lng == null || !name || !kind) continue
    const id = `${String(e.type)}/${String(e.id)}`
    if (seen[id]) continue
    seen[id] = true
    const ja = str(tags['name:ja']) ?? local
    const qid = str(tags.wikidata)
    out.push({
      id, name, nameJa: ja && ja !== name ? ja : null, lat, lng, ...kind,
      cuisine: cuisineLabel(tags.cuisine), hours: simpleHours(tags.opening_hours),
      commonsFile: commonsFileOf(tags), wikidata: qid && /^Q\d+$/.test(qid) ? qid : null,
    })
  }
  return out
}

// Para comparar nombres: sin mayúsculas, acentos, espacios ni signos (el japonés se conserva).
export function normalizeName(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\-–—_.,:;'"’`´()&/·・]+/g, '')
}

export function distanceM(a: LatLng, b: LatLng): number {
  return segmentDistanceM(a, b, b)
}

// Distancia del punto al tramo a–b, en metros (proyección plana: vale para tramos urbanos).
function segmentDistanceM(p: LatLng, a: LatLng, b: LatLng): number {
  const kx = M_PER_DEG * Math.cos(p.lat * (Math.PI / 180))
  const ax = (a.lng - p.lng) * kx
  const ay = (a.lat - p.lat) * M_PER_DEG
  const dx = (b.lng - p.lng) * kx - ax
  const dy = (b.lat - p.lat) * M_PER_DEG - ay
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len))
  return Math.hypot(ax + t * dx, ay + t * dy)
}

// Metros hasta el tramo de ruta más cercano; null si la ruta no tiene ningún punto.
export function distanceToPathM(p: LatLng, path: LatLng[]): number | null {
  if (path.length === 0) return null
  let best = distanceM(p, path[0])
  for (let i = 1; i < path.length; i++) best = Math.min(best, segmentDistanceM(p, path[i - 1], path[i]))
  return best
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} M`
  return `${(m / 1000).toFixed(1).replace('.', ',')} KM`
}

// Cuántos elementos de la ruta del día quedan por delante del punto nuevo: se
// pone tras aquel cuyo tramo siguiente pasa más cerca. `route` son las paradas y
// puntos de guía en orden (null = sin coordenadas); `ends`, el hotel de salida y
// de vuelta. En los empates gana el tramo posterior, y sin hotel de vuelta el
// final de la ruta cuenta como un tramo: lo que queda más allá se añade al final.
export function insertionIndex(p: LatLng, route: (LatLng | null)[], ends: { start?: LatLng | null; end?: LatLng | null } = {}): number {
  const nodes: { at: LatLng; before: number }[] = []
  if (ends.start) nodes.push({ at: ends.start, before: 0 })
  route.forEach((at, i) => { if (at) nodes.push({ at, before: i + 1 }) })
  let best = Infinity
  let index = route.length
  const consider = (d: number, before: number) => {
    if (d > best + 0.5) return
    best = Math.min(best, d)
    index = before
  }
  for (let i = 0; i < nodes.length; i++) {
    const next = nodes[i + 1]?.at ?? ends.end ?? nodes[i].at
    consider(segmentDistanceM(p, nodes[i].at, next), nodes[i].before)
  }
  return index
}

// Quita lo que ya está en el viaje (a 30 m o con el mismo nombre) y los
// duplicados del propio mapa (nodo y contorno del mismo sitio).
export function dedupePois(pois: Poi[], taken: { title: string; titleJa?: string | null; lat: number | null; lng: number | null }[]): Poi[] {
  const names: Record<string, true> = {}
  for (const s of taken) {
    for (const n of [s.title, s.titleJa]) if (n && normalizeName(n)) names[normalizeName(n)] = true
  }
  const out: Poi[] = []
  for (const p of pois) {
    const name = normalizeName(p.name)
    if (names[name] || (p.nameJa && names[normalizeName(p.nameJa)])) continue
    if (taken.some(s => s.lat != null && s.lng != null && distanceM(p, { lat: s.lat, lng: s.lng }) <= 30)) continue
    if (out.some(o => normalizeName(o.name) === name && distanceM(p, o) <= 30)) continue
    out.push(p)
  }
  return out
}

// Lo que se pinta con el filtro elegido, con tope. En TODO se reparte por turnos
// entre los grupos para que ninguno acapare el mapa.
export function visiblePois(pois: Poi[], group: PoiGroup | null, max: number = MAX_SHOWN): Poi[] {
  if (group) return pois.filter(p => p.group === group).slice(0, max)
  const lists = (['food', 'temple', 'shop', 'view', 'culture'] as PoiGroup[]).map(g => pois.filter(p => p.group === g))
  const out: Poi[] = []
  for (let i = 0; out.length < max && lists.some(l => i < l.length); i++) {
    for (const l of lists) if (i < l.length && out.length < max) out.push(l[i])
  }
  return out
}

// Posición en píxeles dentro de la región visible del mapa (x hacia el este, y hacia el sur).
export function toScreen(
  p: LatLng,
  region: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number },
  size: { width: number; height: number },
): { x: number; y: number } {
  return {
    x: size.width * (0.5 + (p.lng - region.longitude) / region.longitudeDelta),
    y: size.height * (0.5 - (p.lat - region.latitude) / region.latitudeDelta),
  }
}

type Rect = { x: number; y: number; w: number; h: number }
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const MARK = 22
const LABEL_H = 18
const LABEL_GAP = 4

// A qué lado de cada marca cabe su nombre sin pisar marcas, obstáculos ni otros
// nombres. `points` va por prioridad; sin entrada en el resultado no hay nombre.
export function placeLabels(
  points: { id: string; x: number; y: number; name: string }[],
  opts: { width: number; height: number; obstacles?: Rect[]; max?: number },
): Record<string, 'right' | 'left'> {
  const max = opts.max ?? 24
  const marks = points.map(p => ({ x: p.x - MARK / 2, y: p.y - MARK / 2, w: MARK, h: MARK }))
  const taken: Rect[] = (opts.obstacles ?? []).slice()
  const out: Record<string, 'right' | 'left'> = {}
  let count = 0
  for (let i = 0; i < points.length && count < max; i++) {
    const p = points[i]
    if (p.x < 0 || p.x > opts.width || p.y < 0 || p.y > opts.height) continue
    const w = Math.min(150, 12 + 6.2 * p.name.length)
    for (const side of ['right', 'left'] as const) {
      const x = side === 'right' ? p.x + MARK / 2 + LABEL_GAP : p.x - MARK / 2 - LABEL_GAP - w
      const box = { x, y: p.y - LABEL_H / 2, w, h: LABEL_H }
      if (box.x < 0 || box.y < 0 || box.x + box.w > opts.width || box.y + box.h > opts.height) continue
      if (marks.some((m, k) => k !== i && overlaps(box, m)) || taken.some(t => overlaps(box, t))) continue
      taken.push(box)
      out[p.id] = side
      count++
      break
    }
  }
  return out
}

// Minutos que añade pasar por el punto: los dos tramos nuevos menos el directo
// (nunca negativo). null si falta alguno.
export function detourMin(toP: number | null | undefined, fromP: number | null | undefined, direct: number | null | undefined): number | null {
  if (toP == null || fromP == null || direct == null) return null
  return Math.max(0, toP + fromP - direct)
}
