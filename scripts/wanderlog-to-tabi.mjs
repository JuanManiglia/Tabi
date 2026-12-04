#!/usr/bin/env node
/**
 * Wanderlog → Tabi importer.
 *
 * Reads a public Wanderlog "shared" plan and emits a Tabi import JSON
 * (the TripExportData shape consumed by the "Importar viaje" button).
 *
 * Usage:
 *   node scripts/wanderlog-to-tabi.mjs <wanderlog-url|local.html> [out.json]
 *
 * Examples:
 *   node scripts/wanderlog-to-tabi.mjs "https://wanderlog.com/view/XXXX/trip/shared" scripts/imports/japan-import.json
 *   node scripts/wanderlog-to-tabi.mjs ./saved.html out.json
 *
 * The plan state lives in `window.__MOBX_STATE__` inside the page HTML.
 */
import fs from 'node:fs'
import path from 'node:path'

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

// ─── helpers ────────────────────────────────────────────────────────────────

async function loadHtml(input) {
  if (/^https?:\/\//i.test(input)) {
    const res = await fetch(input, { headers: { 'user-agent': BROWSER_UA } })
    if (!res.ok) throw new Error(`Fetch failed: HTTP ${res.status}`)
    return await res.text()
  }
  return fs.readFileSync(path.resolve(input), 'utf8')
}

/** Extract a balanced `{...}` object that follows `window.<name> = `. */
function extractAssignment(html, varName) {
  const marker = `window.${varName} = `
  const i = html.indexOf(marker)
  if (i === -1) throw new Error(`Marker not found: ${marker}`)
  const start = html.indexOf('{', i)
  let depth = 0, inStr = false, esc = false
  for (let j = start; j < html.length; j++) {
    const ch = html[j]
    if (inStr) {
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
    } else if (ch === '"') inStr = true
    else if (ch === '{') depth++
    else if (ch === '}') { if (--depth === 0) return html.slice(start, j + 1) }
  }
  throw new Error('Unbalanced braces while extracting state')
}

const quillText = (t) =>
  (t?.ops || []).map((o) => (typeof o.insert === 'string' ? o.insert : '')).join('').trim()

// Wanderlog's public image CDN. Google's `photo_urls` in the state are signed,
// session-bound and expire (→ 403), so we resolve photos from stable imageKeys.
// Sizes: freeImageSmall (~60KB) · freeImageMedium (~200KB) · freeImage (full).
const WL_IMG = 'https://itin-dev.wanderlogstatic.com'
const wlImage = (key, size = 'freeImageMedium') =>
  key ? `${WL_IMG}/${size}/${key}` : null

const daysBetween = (a, b) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

function addDaysISO(iso, n) {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// ─── Google place types → Tabi category ──────────────────────────────────────
// Ordered rules; first matching rule wins. Generic junk types
// (business_park, point_of_interest, establishment…) simply never match.

const CATEGORY_RULES = [
  ['food', /restaurant|_food|^food$|cafe|bakery|noodle|ramen|sushi|izakaya|brewpub|donburi|tonkatsu|tempura|unagi|okonomiyaki|anago|udon|soba|dumpling|meal_|takeaway|snack_bar|confectioner|sweets|grocery|brunch|steakhouse|hamburger|skewer|deep_frying|fish_restaurant|meat_/],
  ['hotel', /lodging|hotel|hostel|inn|ryokan|japanese_inns?/],
  ['transport', /airport|train_station|subway_station|transit_station|bus_station|bus_stop|ferry|cable_car|funicular|transportation_service|parking|taxi|car_rental|station$/],
  ['nightlife', /night_club|^bar$|wine_bar|pub|live_music|comedy_club|karaoke/],
  ['event', /amusement_park|theme_park|video_arcade|water_park|fairground|event_venue|performing_arts|^stage$|movie_theater|casino|bowling/],
  ['nature', /\bpark\b|^park$|city_park|national_park|garden|arboretum|nature|natural_feature|scenic_spot|hiking|trail|wildlife|zoo|aquarium|beach|mountain|forest|botanical|campground|community_garden/],
  ['shopping', /store$|_store|shopping|market|mall|department|boutique|gift_shop|souvenir|outlet/],
  ['wellness', /spa|onsen|hot_spring|sauna|massage|wellness|beauty_salon|gym|fitness/],
  ['sport', /stadium|sports_complex|golf|ski_resort|arena/],
  ['attraction', /tourist_attraction|temple|shrine|place_of_worship|church|mosque|historical|historic|cultural|landmark|museum|gallery|observation_deck|castle|fortress|monument|sculpture|bridge|tower|archaeolog|memorial|library|point_of_interest/],
]

function mapCategory(types = [], metaCategories = []) {
  for (const [cat, re] of CATEGORY_RULES) {
    if (types.some((t) => re.test(t))) return cat
  }
  // fall back to Wanderlog's human-readable categories
  const blob = metaCategories.join(' | ').toLowerCase()
  if (/restaurant|food|cafe|ramen|noodle|sushi|bakery|izakaya/.test(blob)) return 'food'
  if (/hotel|lodging|inn|ryokan/.test(blob)) return 'hotel'
  if (/station|airport|transit|ferry/.test(blob)) return 'transport'
  if (/shop|store|market|mall/.test(blob)) return 'shopping'
  if (/park|nature|garden|scenic|hiking|wildlife/.test(blob)) return 'nature'
  return 'attraction' // sightseeing-heavy trips: safest default
}

const firstComponent = (place, type) =>
  (place?.address_components || []).find((c) => (c.types || []).includes(type))?.long_name || null

// ─── destination consolidation ───────────────────────────────────────────────
// Japanese addresses rarely carry administrative_area_level_1, and `locality`
// fragments big cities into wards (Shibuya, Taito City…). Collapse by metro
// bounding box first; fall back to a translated locality otherwise.
// [displayName, latMin, latMax, lngMin, lngMax, centroidLat, centroidLng]
const METROS = [
  ['Tokio',               35.45, 35.90, 139.40, 140.45, 35.6762, 139.6503],
  ['Osaka',               34.55, 34.92, 135.30, 135.65, 34.6937, 135.5023],
  ['Kioto',               34.88, 35.12, 135.62, 135.88, 35.0116, 135.7681],
  ['Nara',                34.58, 34.76, 135.74, 135.92, 34.6851, 135.8048],
  ['Hiroshima / Miyajima',34.18, 34.52, 132.12, 132.58, 34.3853, 132.4553],
  ['Hakone / Monte Fuji', 35.13, 35.58, 138.68, 139.18, 35.2324, 139.1069],
]
const LOCALITY_ES = { Kyoto: 'Kioto', Tokyo: 'Tokio', Osaka: 'Osaka' }

function metroFor(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null
  for (const m of METROS) {
    if (lat >= m[1] && lat <= m[2] && lng >= m[3] && lng <= m[4]) return m
  }
  return null
}

// ─── core conversion ─────────────────────────────────────────────────────────

function convert(state) {
  const data = state.tripPlanStore?.data
  if (!data) throw new Error('tripPlanStore.data missing')
  const tp = data.tripPlan
  const sections = tp.itinerary?.sections || []
  const metaById = new Map(
    (data.resources?.placeMetadata || []).map((m) => [m.placeId, m]),
  )

  const startDate = tp.startDate || null
  const endDate = tp.endDate || null

  // Map a Wanderlog place block → Tabi place row (sort_order filled by caller).
  const mapPlace = (block) => {
    const p = block.place || {}
    const meta = p.place_id ? metaById.get(p.place_id) : null
    const loc = p.geometry?.location || {}
    const dur =
      meta?.maxMinutesSpent ?? meta?.minMinutesSpent ?? null
    // Prefer the image chosen for this itinerary block; fall back to the
    // place's first catalogue image. (Google's signed photo_urls expire.)
    const imageKey =
      (Array.isArray(block.imageKeys) && block.imageKeys[0]) ||
      (Array.isArray(meta?.imageKeys) && meta.imageKeys[0]) ||
      null
    return {
      title: p.name || 'Sin nombre',
      category: mapCategory(p.types, meta?.categories),
      notes: null,
      address: p.formatted_address || meta?.address || null,
      lat: typeof loc.lat === 'number' ? loc.lat : null,
      lng: typeof loc.lng === 'number' ? loc.lng : null,
      google_place_id: p.place_id || null,
      photo_url: wlImage(imageKey),
      start_time: null,
      end_time: null,
      duration_min: typeof dur === 'number' ? dur : null,
      cost: null,
      is_shared: false,
      split_count: 1,
      segment_note: null,
      sort_order: 0,
    }
  }

  // Walk a section's blocks: place blocks become places; standalone note
  // blocks attach as `segment_note` to the preceding place (or as `notes`
  // on the first following place if the note opens the day).
  const buildPlaces = (section) => {
    const places = []
    let pendingLead = [] // notes seen before any place in this section
    for (const b of section.blocks || []) {
      if (b.type === 'place') {
        const place = mapPlace(b)
        if (pendingLead.length) {
          place.notes = pendingLead.join('\n')
          pendingLead = []
        }
        place.sort_order = places.length
        places.push(place)
      } else if (b.type === 'note') {
        const txt = quillText(b.text)
        if (!txt) continue
        const prev = places[places.length - 1]
        if (prev) prev.segment_note = [prev.segment_note, txt].filter(Boolean).join('\n')
        else pendingLead.push(txt)
      }
    }
    // any trailing lead-only notes (section had notes but no places): drop onto a
    // synthetic note-less place is wrong — instead append to last place's notes.
    if (pendingLead.length && places.length === 0) {
      // no places at all in this section; keep the text as a single note place
      places.push({
        title: '📝 Notas', category: 'custom', notes: pendingLead.join('\n'),
        address: null, lat: null, lng: null, google_place_id: null, photo_url: null,
        start_time: null, end_time: null, duration_min: null, cost: null,
        is_shared: false, split_count: 1, segment_note: null, sort_order: 0,
      })
    }
    return places
  }

  // ── days: build the full [start,end] range so day numbering is stable ──
  const dayPlanSections = sections.filter((s) => s.mode === 'dayPlan' && s.date)
  const byDate = new Map(dayPlanSections.map((s) => [s.date, s]))

  const days = []
  if (startDate && endDate) {
    const total = daysBetween(startDate, endDate) + 1
    for (let i = 0; i < total; i++) {
      const date = addDaysISO(startDate, i)
      const sec = byDate.get(date)
      days.push({
        day_number: i + 1,
        date,
        title: sec ? sec.heading || null : null,
        places: sec ? buildPlaces(sec) : [],
      })
    }
  } else {
    // no trip dates: fall back to one Tabi day per dated section, in order
    dayPlanSections
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((sec, i) =>
        days.push({ day_number: i + 1, date: sec.date, title: sec.heading || null, places: buildPlaces(sec) }),
      )
  }

  // ── wishlist: any placeList section ──
  const wishlist = []
  for (const s of sections.filter((s) => s.mode === 'placeList')) {
    for (const b of s.blocks || []) {
      if (b.type !== 'place') continue
      const place = mapPlace(b)
      place.sort_order = wishlist.length
      wishlist.push(place)
    }
  }

  // ── destinations: consolidated metros, in chronological day order ──
  const destinations = []
  const seen = new Set()
  const addDestination = (block) => {
    const p = block.place || {}
    const loc = p.geometry?.location || {}
    const metro = metroFor(loc.lat, loc.lng)
    let city, lat, lng
    if (metro) {
      city = metro[0]; lat = metro[5]; lng = metro[6]
    } else {
      const raw = firstComponent(p, 'locality') || firstComponent(p, 'administrative_area_level_1')
      if (!raw) return
      city = LOCALITY_ES[raw] || raw
      lat = typeof loc.lat === 'number' ? loc.lat : null
      lng = typeof loc.lng === 'number' ? loc.lng : null
    }
    if (seen.has(city)) return
    seen.add(city)
    destinations.push({ city, country: 'Japón', lat, lng, sort_order: destinations.length })
  }
  // chronological day order first, then anything only present in the wishlist
  const dayBlocksInOrder = [...byDate.keys()]
    .sort()
    .flatMap((date) => (byDate.get(date).blocks || []).filter((b) => b.type === 'place'))
  for (const b of dayBlocksInOrder) addDestination(b)
  for (const s of sections.filter((s) => s.mode === 'placeList'))
    for (const b of (s.blocks || []).filter((b) => b.type === 'place')) addDestination(b)

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    trip: {
      title: tp.title || 'Viaje importado',
      cover_url: wlImage(tp.headerImageKey, 'freeImage'),
      start_date: startDate,
      end_date: endDate,
      currency: 'EUR',
      budget: null,
      notes: null,
      template_description: null,
    },
    destinations,
    days,
    accommodations: [],
    flights: [],
    wishlist,
  }
}

// ─── main ─────────────────────────────────────────────────────────────────────

const [, , input, outArg] = process.argv
if (!input) {
  console.error('Usage: node scripts/wanderlog-to-tabi.mjs <url|html> [out.json]')
  process.exit(1)
}
const out = outArg || 'tabi-import.json'

const html = await loadHtml(input)
const state = JSON.parse(extractAssignment(html, '__MOBX_STATE__'))
const result = convert(state)
fs.writeFileSync(out, JSON.stringify(result, null, 2))

// summary
const placeTotal = result.days.reduce((n, d) => n + d.places.length, 0)
const cats = {}
for (const d of result.days) for (const p of d.places) cats[p.category] = (cats[p.category] || 0) + 1
for (const p of result.wishlist) cats[p.category] = (cats[p.category] || 0) + 1
console.log(`✅ ${out}`)
console.log(`   title:        ${result.trip.title}`)
console.log(`   dates:        ${result.trip.start_date} → ${result.trip.end_date} (${result.days.length} días)`)
console.log(`   places (días): ${placeTotal}`)
console.log(`   wishlist:      ${result.wishlist.length}`)
console.log(`   destinos:      ${result.destinations.map((d) => d.city).join(', ')}`)
console.log(`   categorías:    ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}:${n}`).join('  ')}`)
console.log('\n   días con contenido:')
for (const d of result.days) {
  if (d.places.length) console.log(`     D${String(d.day_number).padStart(2)} ${d.date}  ${d.places.length.toString().padStart(2)} lugares  ${d.title || ''}`)
}
