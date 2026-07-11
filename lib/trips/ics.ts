// iCalendar (.ics) export — plain RFC 5545 text, no dependencies. Times are
// written as "floating" local times on purpose: a 09:00 visit means 09:00
// wherever the traveler is, so events land correctly in the destination's
// timezone without any TZ database.

import type { TripExportData } from './export'

const CRLF = '\r\n'

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** RFC 5545 line folding: continuation lines start with a space. */
function fold(line: string): string {
  if (line.length <= 74) return line
  const parts: string[] = [line.slice(0, 74)]
  for (let i = 74; i < line.length; i += 73) parts.push(' ' + line.slice(i, i + 73))
  return parts.join(CRLF)
}

const dateV = (iso: string) => iso.replace(/-/g, '')

function nextDay(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + 1)
  return dateV(d.toISOString().slice(0, 10))
}

/** "2026-07-14" + "09:30" → "20260714T093000" (floating local) */
const dtLocal = (dateIso: string, time: string) =>
  `${dateV(dateIso)}T${time.slice(0, 5).replace(':', '')}00`

function dtLocalPlusMinutes(dateIso: string, time: string, minutes: number): string {
  const d = new Date(`${dateIso}T${time.slice(0, 5)}:00Z`)
  d.setUTCMinutes(d.getUTCMinutes() + minutes)
  const iso = d.toISOString()
  return `${dateV(iso.slice(0, 10))}T${iso.slice(11, 16).replace(':', '')}00`
}

type EventSpec = {
  uid: string
  summary: string
  /** [DTSTART, DTEND] — all-day (VALUE=DATE) when allDay */
  start: string
  end: string
  allDay: boolean
  location?: string | null
  description?: string | null
}

export function buildTripIcs(data: TripExportData): string {
  const stamp = (data.exported_at ?? new Date().toISOString()).replace(/[-:]/g, '').replace(/\.\d+/, '')
  const events: EventSpec[] = []
  let seq = 0
  const uid = () => `tabi-${dateV(String(data.trip.start_date ?? 'nd'))}-${++seq}@tabi.app`

  // One all-day event per itinerary day, carrying the ordered stop list.
  for (const day of data.days) {
    if (!day.date) continue
    const stops = [...day.places].sort((a, b) => a.sort_order - b.sort_order)
    if (stops.length === 0 && !day.title) continue
    events.push({
      uid: uid(),
      summary: `${data.trip.title} · Día ${day.day_number}${day.title ? ` — ${day.title}` : ''}`,
      start: dateV(day.date),
      end: nextDay(day.date),
      allDay: true,
      description: stops.map((p, i) => `${i + 1}. ${p.title}`).join('\n') || null,
    })

    // Stops with a concrete start time also get their own timed event.
    for (const p of stops) {
      if (!p.start_time) continue
      events.push({
        uid: uid(),
        summary: p.title,
        start: dtLocal(day.date, p.start_time),
        end: p.end_time
          ? dtLocal(day.date, p.end_time)
          : dtLocalPlusMinutes(day.date, p.start_time, p.duration_min ?? 60),
        allDay: false,
        location: p.address,
        description: p.notes,
      })
    }
  }

  for (const f of data.flights) {
    if (!f.departure_date) continue
    const from = f.departure_airport || f.departure_city || ''
    const to   = f.arrival_airport || f.arrival_city || ''
    const name = [f.airline, f.flight_number].filter(Boolean).join(' ')
    const summary = `${name || 'Transporte'}${from || to ? ` · ${from} → ${to}` : ''}`
    const desc = f.confirmation_no ? `Confirmación: ${f.confirmation_no}` : f.notes
    if (f.departure_time) {
      const end = f.arrival_date && f.arrival_time
        ? dtLocal(f.arrival_date, f.arrival_time)
        : dtLocalPlusMinutes(f.departure_date, f.departure_time, 120)
      events.push({ uid: uid(), summary, start: dtLocal(f.departure_date, f.departure_time), end, allDay: false, description: desc })
    } else {
      events.push({ uid: uid(), summary, start: dateV(f.departure_date), end: nextDay(f.departure_date), allDay: true, description: desc })
    }
  }

  for (const a of data.accommodations) {
    const desc = a.confirmation_no ? `Confirmación: ${a.confirmation_no}` : a.notes
    events.push({
      uid: uid(), summary: `Check-in · ${a.name}`, allDay: true,
      start: dateV(a.check_in_date), end: nextDay(a.check_in_date),
      location: a.address, description: desc,
    })
    events.push({
      uid: uid(), summary: `Check-out · ${a.name}`, allDay: true,
      start: dateV(a.check_out_date), end: nextDay(a.check_out_date),
      location: a.address, description: null,
    })
  }

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tabi//Trip Planner//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(data.trip.title)}`,
  ]
  for (const e of events) {
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${e.uid}`)
    lines.push(`DTSTAMP:${stamp}`)
    if (e.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${e.start}`)
      lines.push(`DTEND;VALUE=DATE:${e.end}`)
    } else {
      lines.push(`DTSTART:${e.start}`)
      lines.push(`DTEND:${e.end}`)
    }
    lines.push(`SUMMARY:${esc(e.summary)}`)
    if (e.location)    lines.push(`LOCATION:${esc(e.location)}`)
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')

  return lines.map(fold).join(CRLF) + CRLF
}
