// Repaso del borrador con IA: lo que se le cuenta al modelo y cómo se valida lo
// que devuelve. Módulo PURO: la llamada a la API vive en la ruta del servidor.
// El modelo solo ve lugares del catálogo, numerados; cualquier propuesta que no
// encaje con el viaje real se descarta aquí, antes de llegar al usuario.
import { cityOf } from './cities'
import type { ChangeBody } from './recipe'
import type { Pace } from './types'

export type ReviewPlace = {
  id: string; city: string; name: string; area: string | null
  rank: 1 | 2 | 3; stayMin: number; lat: number; lng: number; why: string; passing: boolean
}
export type ReviewCity = { city: string; days: number; excursion: boolean }
export type ReviewDay = { city: string; cityDay: number; stops: string[] }
export type ReviewInput = { pace: Pace; cities: ReviewCity[]; plan: ReviewDay[]; left: string[] }
export type Proposal = { change: ChangeBody; why: string }
export type Review = { summary: string; proposals: Proposal[] }

export const MAX_PROPOSALS = 6
// Lugares del catálogo que no están en el plan y se ofrecen como alternativa, por ciudad
const CANDIDATES_PER_CITY = 10
const MAX_CITIES = 14
const MAX_DAYS = 30
const MAX_STOPS = 12
const MAX_LEFT = 60
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CITY_RE = /^[a-z]{2,20}$/

const isInt = (v: unknown): v is number => typeof v === 'number' && Math.floor(v) === v
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

// Lo que manda la app: solo ids, claves de ciudad y números. Nada de texto libre.
export function parseReviewInput(body: unknown): ReviewInput | null {
  if (!isRecord(body)) return null
  const pace = body.pace
  if (pace !== 'relajado' && pace !== 'equilibrado' && pace !== 'intenso') return null
  if (!Array.isArray(body.cities) || !Array.isArray(body.plan) || !Array.isArray(body.left)) return null
  if (body.cities.length < 1 || body.cities.length > MAX_CITIES || body.plan.length < 1 || body.plan.length > MAX_DAYS || body.left.length > MAX_LEFT) return null

  const cities: ReviewCity[] = []
  for (const c of body.cities) {
    if (!isRecord(c) || typeof c.city !== 'string' || !CITY_RE.test(c.city) || !isInt(c.days) || c.days < 1 || c.days > MAX_DAYS) return null
    if (cities.some(x => x.city === c.city)) return null
    cities.push({ city: c.city, days: c.days, excursion: c.excursion === true })
  }
  const seen: Record<string, true> = {}
  const plan: ReviewDay[] = []
  for (const d of body.plan) {
    if (!isRecord(d) || typeof d.city !== 'string' || !isInt(d.cityDay) || !Array.isArray(d.stops) || d.stops.length > MAX_STOPS) return null
    const city = cities.filter(c => c.city === d.city)[0]
    if (!city || d.cityDay < 1 || d.cityDay > city.days) return null
    if (plan.some(x => x.city === d.city && x.cityDay === d.cityDay)) return null
    const stops: string[] = []
    for (const id of d.stops) {
      if (typeof id !== 'string' || !ID_RE.test(id) || seen[id]) return null
      seen[id] = true
      stops.push(id)
    }
    plan.push({ city: d.city, cityDay: d.cityDay, stops })
  }
  const left: string[] = []
  for (const id of body.left) {
    if (typeof id !== 'string' || !ID_RE.test(id)) return null
    if (!seen[id]) { seen[id] = true; left.push(id) }
  }
  return { pace, cities, plan, left }
}

// Ids que hay que leer del catálogo, y ciudades de las que traer alternativas
export function reviewIds(input: ReviewInput): string[] {
  return input.plan.reduce<string[]>((all, d) => all.concat(d.stops), []).concat(input.left)
}

export const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'proposals'],
  properties: {
    summary: { type: 'string', description: 'Una frase en español con la valoración general del itinerario.' },
    proposals: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'city', 'place', 'n', 'why'],
        properties: {
          kind: { type: 'string', enum: ['moveStop', 'addStop', 'removeStop', 'cityDays'] },
          city: { type: 'string', description: 'Clave de la ciudad, tal como aparece entre corchetes.' },
          place: { type: 'integer', description: 'Número del lugar (el de la L). 0 en cityDays.' },
          n: { type: 'integer', description: 'moveStop y addStop: día de destino dentro de la ciudad. cityDays: días nuevos de la ciudad. removeStop: 0.' },
          why: { type: 'string', description: 'Motivo en español, una frase de menos de 140 caracteres.' },
        },
      },
    },
  },
} as const

const RANK = { 1: 'imprescindible', 2: 'muy recomendable', 3: 'solo si interesa el tema' } as const
const PACE = {
  relajado: 'relajado (hasta 3 paradas y unas 5 horas de visita al día)',
  equilibrado: 'equilibrado (unas 4 paradas y 6,5 horas de visita al día)',
  intenso: 'intenso (hasta 6 paradas y 8 horas de visita al día)',
} as const

// Alternativas de una ciudad: lo mejor del catálogo que no está en el plan
function candidatesOf(city: string, places: ReviewPlace[], used: Record<string, true>): ReviewPlace[] {
  return places
    .filter(p => p.city === city && !p.passing && !used[p.id])
    .sort((a, b) => a.rank - b.rank || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, CANDIDATES_PER_CITY)
}

export function buildReviewPrompt(input: ReviewInput, places: ReviewPlace[]): { system: string; user: string; refs: string[] } {
  const byId: Record<string, ReviewPlace> = {}
  for (const p of places) byId[p.id] = p
  const refs: string[] = []
  const refOf: Record<string, number> = {}
  const ref = (id: string) => {
    if (!refOf[id]) { refs.push(id); refOf[id] = refs.length }
    return `L${refOf[id]}`
  }
  const line = (p: ReviewPlace) =>
    `${ref(p.id)} | ${p.name} | ${p.area ?? 'sin barrio'} | ${RANK[p.rank]} | ${p.stayMin} min | ${p.lat.toFixed(4)},${p.lng.toFixed(4)}${p.passing ? ' | de paso' : ''} | ${p.why}`
  const used: Record<string, true> = {}
  for (const id of reviewIds(input)) used[id] = true

  const blocks: string[] = []
  for (const c of input.cities) {
    const meta = cityOf(c.city)
    const head = `## ${meta?.name ?? c.city} [${c.city}] · ${c.days} ${c.days === 1 ? 'día' : 'días'}${c.excursion ? ' · excursión de ida y vuelta' : ` · pide al menos ${meta?.minNights ?? 1}`}`
    const days = input.plan.filter(d => d.city === c.city).sort((a, b) => a.cityDay - b.cityDay).map(d => {
      const stops = d.stops.map(id => byId[id]).filter(Boolean)
      const minutes = stops.reduce((s, p) => s + p.stayMin, 0)
      return `Día ${d.cityDay} (${stops.length} paradas, ${minutes} min de visita):\n${stops.length > 0 ? stops.map(line).join('\n') : '(libre)'}`
    })
    const left = input.left.map(id => byId[id]).filter(p => p && p.city === c.city)
    const more = candidatesOf(c.city, places, used)
    blocks.push([
      head,
      ...days,
      left.length > 0 ? `Elegidos por el viajero que no han cabido:\n${left.map(line).join('\n')}` : null,
      more.length > 0 ? `Otros lugares del catálogo, no elegidos:\n${more.map(line).join('\n')}` : null,
    ].filter(Boolean).join('\n'))
  }

  const system = [
    'Eres el revisor de itinerarios de Tabi, una app para planificar viajes a Japón. Recibes un borrador hecho por reglas y propones mejoras concretas.',
    'Cada línea de lugar tiene: número, nombre, barrio, importancia, tiempo de visita, coordenadas y motivo para ir.',
    'Solo puedes proponer cuatro tipos de cambio:',
    '- moveStop: llevar un lugar que ya está en el plan a otro día de SU MISMA ciudad.',
    '- addStop: meter en un día un lugar de esa ciudad que no está en el plan (de los que no han cabido o de los no elegidos).',
    '- removeStop: quitar un lugar del plan.',
    '- cityDays: cambiar cuántos días tiene una ciudad. El viaje no se alarga: los días que gana una los pierde otra.',
    'Reglas:',
    `- Como mucho ${MAX_PROPOSALS} propuestas, las que más mejoran el viaje primero. Si el plan está bien, devuelve menos o ninguna.`,
    '- Usa solo lugares de la lista, por su número. No inventes lugares.',
    '- Básate en los datos: distancia entre coordenadas (un día no debe cruzar la ciudad varias veces), minutos de visita frente al ritmo, días frente a lo que pide cada ciudad, e imprescindibles que se han quedado fuera.',
    '- No des como hecho horarios, precios, días de cierre ni aforos: no los tienes.',
    '- No propongas dos cambios que se pisen (mover y quitar el mismo lugar).',
    '- El motivo va en español, en una frase corta y concreta, hablándole de tú al viajero.',
  ].join('\n')
  const user = `Ritmo del viaje: ${PACE[input.pace]}.\n\n${blocks.join('\n\n')}`
  return { system, user, refs }
}

// Convierte la respuesta del modelo en cambios válidos para este viaje. Lo que
// no cuadra (lugar de otra ciudad, día que no existe, cambio sin efecto) se tira.
export function toProposals(output: unknown, input: ReviewInput, places: ReviewPlace[], refs: string[]): Review {
  const byId: Record<string, ReviewPlace> = {}
  for (const p of places) byId[p.id] = p
  const dayOf: Record<string, number> = {}
  for (const d of input.plan) for (const id of d.stops) dayOf[id] = d.cityDay

  const out: Proposal[] = []
  const touched: Record<string, true> = {}
  const raw = isRecord(output) && Array.isArray(output.proposals) ? output.proposals : []
  for (const r of raw) {
    if (out.length >= MAX_PROPOSALS) break
    if (!isRecord(r) || typeof r.city !== 'string' || typeof r.why !== 'string') continue
    const why = r.why.replace(/\s+/g, ' ').trim().slice(0, 200)
    const city = input.cities.filter(c => c.city === r.city)[0]
    if (!city || why === '' || !isInt(r.n)) continue

    if (r.kind === 'cityDays') {
      if (r.n < 1 || r.n > MAX_DAYS || r.n === city.days || touched[`city:${city.city}`]) continue
      touched[`city:${city.city}`] = true
      out.push({ change: { kind: 'cityDays', city: city.city, days: r.n }, why })
      continue
    }
    const id = isInt(r.place) ? refs[r.place - 1] : undefined
    const place = id ? byId[id] : undefined
    if (!id || !place || place.city !== city.city || touched[id]) continue
    const inPlan = dayOf[id] !== undefined
    if (r.kind === 'removeStop') {
      if (!inPlan) continue
      out.push({ change: { kind: 'removeStop', city: city.city, placeId: id }, why })
    } else if (r.kind === 'moveStop') {
      if (!inPlan || r.n < 1 || r.n > city.days || r.n === dayOf[id]) continue
      out.push({ change: { kind: 'moveStop', city: city.city, placeId: id, day: r.n }, why })
    } else if (r.kind === 'addStop') {
      if (inPlan || r.n < 1 || r.n > city.days) continue
      out.push({ change: { kind: 'addStop', city: city.city, placeId: id, day: r.n }, why })
    } else {
      continue
    }
    touched[id] = true
  }
  const summary = isRecord(output) && typeof output.summary === 'string' ? output.summary.replace(/\s+/g, ' ').trim().slice(0, 300) : ''
  return { summary, proposals: out }
}
