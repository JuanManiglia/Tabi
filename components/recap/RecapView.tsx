import { DAY_COLORS } from '@/lib/trips/routes'
import { type DayWithPlaces } from '@/lib/trips/places'
import { type TripWithStatus } from '@/lib/trips/queries'
import { RecapTracker } from './RecapTracker'

// Recap público del viaje — página bonita y compartible al terminar: hero,
// stats, croquis SVG de la ruta (gratis, sin mapa de pago), highlights día a
// día y mosaico de fotos. Presentacional puro: el fetch vive en la page.

const CATEGORY_EMOJI: Record<string, string> = {
  attraction: '🏛️', nature: '🌿', food: '🍜', hotel: '🛏️', transport: '🚉',
  event: '🎫', shopping: '🛍️', nightlife: '🌙', sport: '🏃', wellness: '💆', custom: '📍',
}
const CATEGORY_LABEL: Record<string, string> = {
  attraction: 'atracciones', nature: 'naturaleza', food: 'sitios para comer', hotel: 'hoteles',
  transport: 'transportes', event: 'eventos', shopping: 'compras', nightlife: 'vida nocturna',
  sport: 'deporte', wellness: 'bienestar', custom: 'otros',
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

type Pt = { x: number; y: number }

/** Croquis de la ruta: coordenadas normalizadas a un viewBox, una polilínea
 *  por día con su color. Sin tiles ni APIs — puro SVG. */
function buildSketch(days: DayWithPlaces[]) {
  const W = 640, H = 340, PAD = 30
  const located = days.map(d => d.places.filter(p => p.lat != null && p.lng != null))
  const all = located.flat()
  if (all.length < 2) return null

  const lats = all.map(p => p.lat!), lngs = all.map(p => p.lng!)
  const minLat = Math.min(...lats), maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs)
  const spanLat = Math.max(maxLat - minLat, 0.0005)
  const spanLng = Math.max(maxLng - minLng, 0.0005)

  const toPt = (lat: number, lng: number): Pt => ({
    x: PAD + ((lng - minLng) / spanLng) * (W - PAD * 2),
    y: PAD + (1 - (lat - minLat) / spanLat) * (H - PAD * 2),
  })

  const lines = located
    .map((pls, i) => ({
      color: DAY_COLORS[i % DAY_COLORS.length],
      pts: pls.map(p => toPt(p.lat!, p.lng!)),
    }))
    .filter(l => l.pts.length > 0)

  return { W, H, lines }
}

const fmtDate = (iso: string | null, opts: Intl.DateTimeFormatOptions) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', opts) : null

export function RecapView({ trip, itinerary }: { trip: TripWithStatus; itinerary: DayWithPlaces[] }) {
  const allPlaces = itinerary.flatMap(d => d.places)
  const cities    = trip.destinations.map(d => d.city).filter(Boolean)

  // Km recorridos: suma de tramos consecutivos dentro de cada día
  let totalKm = 0
  for (const day of itinerary) {
    const pts = day.places.filter(p => p.lat != null && p.lng != null)
    for (let i = 1; i < pts.length; i++) {
      totalKm += haversineKm({ lat: pts[i - 1].lat!, lng: pts[i - 1].lng! }, { lat: pts[i].lat!, lng: pts[i].lng! })
    }
  }

  const byCat = new Map<string, number>()
  for (const p of allPlaces) byCat.set(p.category, (byCat.get(p.category) ?? 0) + 1)
  const topCats = Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3)

  const photos = allPlaces.filter(p => p.photo_url).slice(0, 12)
  const sketch = buildSketch(itinerary)

  const dateRange = [
    fmtDate(trip.start_date, { day: 'numeric', month: 'long' }),
    fmtDate(trip.end_date, { day: 'numeric', month: 'long', year: 'numeric' }),
  ].filter(Boolean).join(' — ')

  return (
    <div className="min-h-screen bg-canvas">
      <RecapTracker />
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <div className="relative h-[300px] md:h-[380px] overflow-hidden">
        {trip.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={trip.cover_url} alt={trip.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-brand-400 to-brand-500" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 max-w-2xl mx-auto px-6 pb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/70">Recap del viaje</p>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-white mt-1 leading-tight">{trip.title}</h1>
          <p className="text-sm text-white/80 mt-1.5">
            {[cities.join(' · '), dateRange].filter(Boolean).join('  ·  ')}
          </p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-6 py-8 space-y-8">

        {/* ── Stats ───────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <RecapStat value={String(itinerary.length)} label={itinerary.length === 1 ? 'día' : 'días'} />
          <RecapStat value={String(allPlaces.length)} label={allPlaces.length === 1 ? 'lugar' : 'lugares'} />
          <RecapStat value={String(Math.max(cities.length, 1))} label={cities.length === 1 ? 'ciudad' : 'ciudades'} />
          <RecapStat value={totalKm >= 1 ? `${Math.round(totalKm)} km` : '—'} label="recorridos" />
        </div>

        {topCats.length > 0 && (
          <div className="flex flex-wrap gap-2 justify-center">
            {topCats.map(([cat, n]) => (
              <span key={cat} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-muted bg-surface border border-ink/[0.06] rounded-full px-3.5 py-1.5">
                {CATEGORY_EMOJI[cat] ?? '📍'} {n} {CATEGORY_LABEL[cat] ?? cat}
              </span>
            ))}
          </div>
        )}

        {/* ── Croquis de la ruta ──────────────────────────────────────── */}
        {sketch && (
          <div className="bg-surface rounded-3xl border border-ink/[0.06] shadow-card p-5">
            <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint mb-3">La ruta</p>
            <svg viewBox={`0 0 ${sketch.W} ${sketch.H}`} className="w-full h-auto" role="img" aria-label="Croquis de la ruta del viaje">
              {sketch.lines.map((line, i) => (
                <g key={i}>
                  {line.pts.length > 1 && (
                    <polyline
                      points={line.pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                      fill="none"
                      stroke={line.color}
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      strokeDasharray="1 6"
                    />
                  )}
                  {line.pts.map((p, j) => (
                    <circle key={j} cx={p.x} cy={p.y} r="5" fill={line.color} stroke="white" strokeWidth="2" />
                  ))}
                </g>
              ))}
            </svg>
            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-3">
              {itinerary.map((d, i) => (
                <span key={d.id} className="inline-flex items-center gap-1.5 text-[10.5px] text-ink-faint">
                  <span className="w-2 h-2 rounded-full" style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />
                  Día {d.day_number}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* ── Día a día ───────────────────────────────────────────────── */}
        <div className="space-y-4">
          {itinerary.map((day, i) => {
            const color = DAY_COLORS[i % DAY_COLORS.length]
            if (day.places.length === 0) return null
            return (
              <div key={day.id} className="bg-surface rounded-3xl border border-ink/[0.06] shadow-card overflow-hidden">
                <div className="h-[3px]" style={{ background: color }} />
                <div className="p-5">
                  <p className="text-sm font-bold text-ink capitalize">
                    Día {day.day_number}
                    {day.date && <span className="font-normal text-ink-faint"> · {fmtDate(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
                    {day.title && <span className="font-normal italic text-ink-muted"> — {day.title}</span>}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {day.places.map(p => (
                      <span key={p.id} className="inline-flex items-center gap-1 text-[12px] text-ink-muted bg-surface-subtle rounded-full px-2.5 py-1">
                        {CATEGORY_EMOJI[p.category] ?? '📍'} {p.title}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Fotos ───────────────────────────────────────────────────── */}
        {photos.length >= 3 && (
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-ink-faint mb-3">Momentos</p>
            <div className="grid grid-cols-3 gap-2">
              {photos.map(p => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={p.id}
                  src={p.photo_url!}
                  alt={p.title}
                  loading="lazy"
                  className="w-full aspect-square object-cover rounded-2xl"
                />
              ))}
            </div>
          </div>
        )}

        {/* ── CTA ─────────────────────────────────────────────────────── */}
        <div className="text-center py-6 border-t border-ink/[0.06]">
          <p className="font-display text-lg font-semibold text-ink">¿Tu próxima aventura?</p>
          <p className="text-sm text-ink-muted mt-1">Este viaje se planeó con Tabi — itinerarios, mapa, presupuesto y grupo en un solo sitio.</p>
          <a
            href="/"
            className="inline-flex items-center justify-center mt-4 px-6 py-3 rounded-full bg-brand-400 text-white text-sm font-semibold hover:bg-brand-500 transition-colors shadow-floating"
          >
            Planea tu viaje gratis
          </a>
        </div>
      </div>
    </div>
  )
}

function RecapStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card px-3 py-4 text-center">
      <p className="font-display text-2xl font-bold text-ink leading-none">{value}</p>
      <p className="text-[11px] text-ink-faint mt-1.5">{label}</p>
    </div>
  )
}
