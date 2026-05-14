export type TripStatus = 'planning' | 'active' | 'past'

export function deriveStatus(startDate: string | null, endDate: string | null): TripStatus {
  if (!startDate || !endDate) return 'planning'
  // Uses UTC date — status may lag local date by up to one day for users east of UTC.
  // Revisit when trip_destinations.timezone data is available.
  const today = new Date().toISOString().split('T')[0]
  if (startDate > today) return 'planning'
  if (endDate < today) return 'past'
  return 'active'
}

type DayInsert = {
  trip_id: string
  day_number: number
  date: string
}

export function generateDays(tripId: string, startDate: string | null, endDate: string | null): DayInsert[] {
  if (!startDate || !endDate) return []
  if (endDate < startDate) return []
  const days: DayInsert[] = []
  // Append T00:00:00 to force local-date parsing and avoid UTC off-by-one in timezones east of UTC
  const current = new Date(startDate + 'T00:00:00')
  const end = new Date(endDate + 'T00:00:00')
  let dayNumber = 1

  while (current <= end) {
    const y = current.getFullYear()
    const m = String(current.getMonth() + 1).padStart(2, '0')
    const d = String(current.getDate()).padStart(2, '0')
    days.push({ trip_id: tripId, day_number: dayNumber++, date: `${y}-${m}-${d}` })
    current.setDate(current.getDate() + 1)
  }

  return days
}
