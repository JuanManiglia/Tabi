// Ronda R (R1a) — next-pwa DESENCHUFADO. Generaba public/sw.js con workbox en
// cada `next build` (incluida la build de producción en Vercel, donde
// `disable` es false) — así que si lo dejábamos wrapeando nextConfig,
// pisaría el service worker artesanal en el próximo deploy. Motivo de fondo
// para quitarlo del todo: su runtimeCaching hacía CacheFirst sobre TODA la
// REST de Supabase (datos de sesión/viaje cacheados a ciegas 24h) — justo lo
// que R1a evita a mano. La dependencia sigue en package.json sin usarse (npm
// local roto, no se toca el lockfile); si algún día se arregla npm, se puede
// desinstalar limpio.
//
// Security headers applied to every route. CSP is intentionally permissive on
// connect/img/script because the app loads Google Maps, Supabase, Unsplash and
// uses Next inline runtime; tighten further only with testing. frame-ancestors
// 'none' blocks clickjacking; the app is not meant to be embedded.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), interest-cohort=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://*.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https:",
      "font-src 'self' https://fonts.gstatic.com data:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://maps.googleapis.com https://places.googleapis.com https://api.anthropic.com https://api.unsplash.com https://*.open-meteo.com https://api.frankfurter.dev https://*.posthog.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Las actions del viaje ya no llaman a revalidatePath (ronda S6), así que el
  // router cache de páginas dinámicas (30 s) serviría la ficha del viaje SIN
  // lo editado al volver a ella. 0 = siempre se pide fresca al navegar.
  experimental: { staleTimes: { dynamic: 0 } },
  async headers() {
    return [
      {
        // Security headers on every route
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // Ensure assetlinks.json is served with correct Content-Type for Android TWA verification
        source: '/.well-known/assetlinks.json',
        headers: [
          { key: 'Content-Type', value: 'application/json' },
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
    ]
  },
}
module.exports = nextConfig
