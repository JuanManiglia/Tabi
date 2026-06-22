// Photo proxy for Google Places (New) photos.
//
// Why: previously photo URLs embedded the Maps API key (`...&key=...`) right in
// the client/HTML and billed Google on EVERY view. This route hides the key
// server-side and lets Vercel's CDN cache the image (immutable per name+width),
// so Google is billed at most once per photo per edge instead of per view —
// the dominant cost driver. Public (works on shared trips too).

export const runtime = 'nodejs'

// Server-only key (never shipped to the browser) with fallback to the public one.
const API_KEY = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!

// SSRF guard: only accept real Google Places photo resource names so this can't
// be turned into an open fetch proxy.
const NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const name = searchParams.get('name') ?? ''
  if (!NAME_RE.test(name)) return new Response('Invalid photo', { status: 400 })

  let w = parseInt(searchParams.get('w') ?? '400', 10)
  if (!Number.isFinite(w)) w = 400
  w = Math.min(Math.max(w, 80), 1200)

  const upstream = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=${w}&key=${API_KEY}`

  let res: Response
  try {
    // The CDN caches our response (Cache-Control below); this upstream call only
    // runs on a cache miss, so no need to also cache it in the Next data cache.
    res = await fetch(upstream, { cache: 'no-store' })
  } catch {
    return new Response('Upstream error', { status: 502 })
  }
  if (!res.ok) return new Response('Not found', { status: 404 })

  const buf = await res.arrayBuffer()
  return new Response(buf, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'image/jpeg',
      // Immutable for a given name+width → cache hard at the edge (1y) and in the
      // browser (1d). This is what turns "billed per view" into "billed once".
      'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
    },
  })
}
