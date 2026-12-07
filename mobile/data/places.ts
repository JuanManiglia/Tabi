import type { Row, Snapshot } from '@/lib/sync'

export type Place = {
  id: string
  trip_day_id: string
  sort_order: number
  title: string
  title_ja: string | null
  start_time: string
  walk_min: number | null
  tag: string | null
  kind: 'place' | 'food'
  visited_at: string | null
  visited_by: string | null
}

// Lugares del viaje ordenados por sort_order.
export function selectPlaces(view: Snapshot): Place[] {
  return (view.places as Row[]).map(r => r as unknown as Place).sort((a, b) => a.sort_order - b.sort_order)
}

export const pad2 = (n: number) => String(n).padStart(2, '0')
