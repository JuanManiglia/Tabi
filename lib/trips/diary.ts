export interface DiaryEntry {
  id: string
  trip_id: string
  day_id: string | null
  place_id: string | null
  author_id: string
  content: string
  sort_order: number
  created_at: string
  updated_at: string
  // Joined fields (optional, from queries with joins)
  place_title?: string | null
  day_number?: number | null
  day_date?: string | null
}
