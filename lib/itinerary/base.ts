// De dónde se sale por la mañana y adónde se vuelve por la noche: el alojamiento
// reservado para esas fechas. Módulo PURO.

export type BaseStay = { title: string; date: string | null; endDate: string | null; lat?: number | null; lng?: number | null }
export type BasePoint = { title: string; lat: number; lng: number }

const point = (s: BaseStay | undefined): BasePoint | null =>
  s && typeof s.lat === 'number' && typeof s.lng === 'number' ? { title: s.title, lat: s.lat, lng: s.lng } : null

// `start`: donde se durmió la noche anterior (entrada antes de ese día, salida ese
// día o después). `end`: donde se duerme esa noche (entrada ese día o antes, salida
// después). El primer día no hay `start` y el último no hay `end`; el día que se
// cambia de hotel, cada uno es un alojamiento distinto. Sin coordenadas, no cuenta.
export function dayBase(stays: BaseStay[], date: string | null): { start: BasePoint | null; end: BasePoint | null } {
  if (!date) return { start: null, end: null }
  const dated = stays.filter((s): s is BaseStay & { date: string; endDate: string } => !!s.date && !!s.endDate)
  return {
    start: point(dated.find(s => s.date < date && date <= s.endDate)),
    end: point(dated.find(s => s.date <= date && date < s.endDate)),
  }
}
