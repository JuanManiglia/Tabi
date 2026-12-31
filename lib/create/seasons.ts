// Cuándo conviene ir a cada ciudad y qué periodos del año afectan a cualquier
// viaje a Japón. Módulo PURO: sin red y sin fecha del sistema.
// Los datos salen de las normales climáticas de la JMA (1991–2020), japan-guide.com,
// JNTO y guías locales, revisados en diciembre de 2026. Son medias: cada año se
// mueve unos días.
import { cityOf } from './cities'

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

export const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// Meses (1–12) buenos y difíciles para Japón en general; cada ciudad tiene los suyos
export const JAPAN_GOOD_MONTHS = [3, 4, 5, 10, 11]
export const JAPAN_HARD_MONTHS = [6, 7, 8]

// Meses seguidos como tramos: [3,4,5,10,11] → 'MAR–MAY · OCT–NOV'. Un tramo puede
// cruzar el fin de año: [10,11,12,1,2] → 'OCT–FEB'.
export function monthRanges(months: number[]): string {
  const on = (m: number) => months.indexOf(((m - 1 + 12) % 12) + 1) >= 0
  if (months.length === 0) return ''
  if (months.length >= 12) return 'TODO EL AÑO'
  const out: string[] = []
  // Se empieza en un mes marcado cuyo anterior no lo esté, para no partir un tramo
  let start = 1
  while (!(on(start) && !on(start - 1))) start++
  for (let i = 0; i < 12; i++) {
    const m = start + i
    if (!on(m) || on(m - 1)) continue
    let end = m
    while (on(end + 1) && end - m < 11) end++
    const a = MONTHS[(m - 1) % 12]
    const b = MONTHS[(end - 1) % 12]
    out.push(a === b ? a : `${a}–${b}`)
  }
  return out.join(' · ')
}

export type CitySeason = { kind: 'best' | 'hard' | 'plain'; note: string | null }

// Cómo es un mes (1–12) en una ciudad. La nota solo acompaña a los meses difíciles.
export function citySeason(city: string, month: number): CitySeason {
  const c = cityOf(city)
  if (!c) return { kind: 'plain', note: null }
  if (c.hardMonths.indexOf(month) >= 0) return { kind: 'hard', note: c.seasonNote }
  if (c.bestMonths.indexOf(month) >= 0) return { kind: 'best', note: null }
  return { kind: 'plain', note: null }
}

type Period = { key: string; from: [number, number]; to: [number, number]; title: string; note: string }

// Periodos que se repiten cada año, [mes, día] incluidos
const PERIODS: Period[] = [
  { key: 'sakura', from: [3, 24], to: [4, 8], title: 'Cerezos en flor', note: 'La época más bonita y también la más llena y cara, sobre todo en Kioto. La fecha exacta cambia cada año.' },
  { key: 'golden', from: [4, 29], to: [5, 5], title: 'Golden Week', note: 'Medio Japón viaja esos días: trenes y alojamiento se agotan. Reserva cuanto antes.' },
  { key: 'tsuyu', from: [6, 6], to: [7, 20], title: 'Temporada de lluvias', note: 'No llueve a diario y hay menos gente. Lleva paraguas y ten a mano planes de interior.' },
  { key: 'obon', from: [8, 13], to: [8, 16], title: 'Obon', note: 'Fiesta familiar: mucha gente viajando y alojamiento más caro.' },
  { key: 'tifones', from: [8, 1], to: [9, 30], title: 'Pico de tifones', note: 'Si pasa uno, puede parar trenes y vuelos uno o dos días. Deja margen antes del vuelo de vuelta.' },
  { key: 'koyo', from: [11, 15], to: [11, 30], title: 'Hojas de otoño', note: 'Tokio y Kioto en su mejor color. Kioto, Nikko y Miyajima se llenan los fines de semana.' },
  { key: 'newyear', from: [12, 29], to: [1, 4], title: 'Año Nuevo', note: 'Muchos museos, tiendas y restaurantes cierran, sobre todo el 1 de enero. Los santuarios grandes tienen colas.' },
]

const code = (m: number, d: number) => m * 100 + d

function inPeriod(p: Period, m: number, d: number): boolean {
  const x = code(m, d)
  const a = code(p.from[0], p.from[1])
  const b = code(p.to[0], p.to[1])
  return a <= b ? x >= a && x <= b : x >= a || x <= b
}

// Periodos del año que tocan un viaje que empieza en `startDate` ('YYYY-MM-DD') y
// dura `days` días, en orden de calendario del viaje.
export function tripPeriods(startDate: string | null, days: number): { key: string; title: string; note: string }[] {
  const m = startDate ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate) : null
  if (!m || !(days >= 1)) return []
  const t0 = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const found: Period[] = []
  for (let i = 0; i < Math.min(days, 366); i++) {
    const d = new Date(t0 + i * 86_400_000)
    for (const p of PERIODS) {
      if (found.indexOf(p) < 0 && inPeriod(p, d.getUTCMonth() + 1, d.getUTCDate())) found.push(p)
    }
  }
  return found.map(p => ({ key: p.key, title: p.title, note: p.note }))
}
