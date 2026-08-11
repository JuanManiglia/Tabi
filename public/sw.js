// Ronda R (R1a) — service worker ARTESANAL, sin workbox ni dependencias (npm
// local roto — nada que instalar). Reemplaza al que generaba next-pwa (ver
// next.config.js): aquel apuntaba a una lista de chunks con hash de un build
// viejo (rota en cuanto se despliega código nuevo) y hacía CacheFirst sobre
// TODA la REST de Supabase — datos de sesión/viaje servidos de una caché de
// hasta 24h de antigüedad sin que nadie lo pidiera. Este archivo evita los
// dos problemas a propósito:
//
//   1. Nada de lista de precache con hashes a mano — sin build local no hay
//      forma de mantenerla al día (esa fue exactamente la causa del bug
//      anterior). En vez de eso, cachea EN CALIENTE la primera vez que se
//      pide cada recurso (fetch handler más abajo) — el shell queda
//      disponible offline después de la primera visita con red, que es
//      exactamente lo que necesita la APK (server.url → /launch).
//   2. /api/, dominios de Supabase y /auth/ NUNCA se cachean — siempre red
//      directa. Los datos del viaje para lectura offline los resuelve la
//      snapshot de IndexedDB (R1b), no este service worker. Única excepción:
//      /api/place-photo con miniatura pequeña — es un proxy de IMAGEN público
//      e inmutable, no datos de sesión (ver el fetch handler más abajo).
//
// SW_VERSION: bump A MANO cuando cambie la lógica de este archivo. Sin build
// step, Next no puede inyectar aquí el commit SHA — un string desactualizado
// simplemente significa que los clientes tardan un poco más en recoger la
// versión nueva (el navegador re-descarga y compara sw.js byte a byte en
// cada visita; si cambia, activa la nueva versión igual, esto solo afecta al
// naming de las cachés para el barrido de `activate`).
const SW_VERSION = 'r3-1'
const SHELL_CACHE   = `tabi-shell-${SW_VERSION}`
const STATIC_CACHE  = `tabi-static-${SW_VERSION}`
const RUNTIME_CACHE = `tabi-runtime-${SW_VERSION}`
// Ronda R (R1b) — miniaturas de foto de tarjeta, LRU de 50 (ver fetch handler).
const PHOTO_CACHE = `tabi-photos-${SW_VERSION}`
// Ronda R (R3) — documentos subidos (billetes, PDFs). Pocos por viaje pero
// críticos (el QR de un vuelo debe abrir en modo avión) — LRU generoso, no
// agresivo como las fotos.
const DOC_CACHE = `tabi-docs-${SW_VERSION}`
const KNOWN_CACHES = [SHELL_CACHE, STATIC_CACHE, RUNTIME_CACHE, PHOTO_CACHE, DOC_CACHE]

// Únicos archivos que sí es seguro precachear a ciegas: URLs ESTABLES sin
// hash de contenido, así que no se quedan huérfanas en el próximo deploy.
const SHELL_PRECACHE = [
  '/manifest.json',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/tabi-icon.png',
]

// Nunca pasa por caché — siempre red directa, y si falla, falla (la app
// decide cómo degradar, no este service worker).
const NEVER_CACHE_PATTERNS = [/\/api\//, /\.supabase\.co/, /\/auth\//]
const isNeverCache = (url) => NEVER_CACHE_PATTERNS.some((re) => re.test(url))

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      cache.addAll(SHELL_PRECACHE).catch(() => {
        // best-effort — un icono que falle no debe tumbar la instalación
      })
    )
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Lista blanca, no lista negra: cualquier caché que NO sea una de las
      // 3 actuales se borra, sea de una versión vieja de este mismo SW o del
      // next-pwa/workbox que reemplazó (Ronda R, adición de team-lead tras
      // ver el hallazgo del CacheFirst de 24h sobre Supabase) — sus nombres
      // eran "start-url", "supabase-api-cache" y el precache de workbox
      // (algo como "workbox-precache-v2-<origin>/"). Filtrar solo por
      // prefijo "tabi-" dejaba esas cachés huérfanas para siempre en
      // cualquier móvil que ya tuviera el SW viejo registrado — nunca se
      // habrían borrado solas.
      const names = await caches.keys()
      await Promise.all(
        names.filter((n) => !KNOWN_CACHES.includes(n)).map((n) => caches.delete(n))
      )
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Ronda R (R1b) — miniaturas de tarjeta ("Fotos: miniaturas... vía el SW,
  // runtime cache limitado ~50 LRU; las grandes no"): /api/place-photo es un
  // proxy de imagen público e inmutable por name+width (la propia ruta ya
  // manda Cache-Control: immutable, ver app/api/place-photo/route.ts) — nada
  // de datos de sesión, así que se excluye del bloqueo genérico de /api/ de
  // abajo. Solo width pequeño (miniatura de tarjeta, w<=400 — ver los
  // photoProxyUrl(..., 320/400) de app/actions/ai.ts); las fotos grandes
  // (hero, galería) se dejan pasar sin tocar, dependen del caché HTTP normal.
  if (url.pathname === '/api/place-photo') {
    const w = parseInt(url.searchParams.get('w') ?? '400', 10)
    if (Number.isFinite(w) && w <= 400) {
      event.respondWith(cacheFirst(request, PHOTO_CACHE, 50))
    }
    return
  }

  // Ronda R (R3) — documentos subidos (billetes, PDFs): URLs FIRMADAS de
  // Supabase Storage bajo el bucket trip-docs. Cruzan origen (*.supabase.co)
  // así que también se excluyen del bloqueo genérico de abajo — no son datos
  // de sesión, es el archivo que el usuario mismo subió. La firma
  // (?token=...) cambia en CADA carga de la lista (createSignedUrls se
  // refirma siempre), así que cachear por URL exacta nunca acertaría un
  // segundo hit — se normaliza a la URL SIN query para la clave de caché
  // (ver cacheFirstIgnoreQuery). El QR de un vuelo debe poder abrirse en
  // modo avión: por eso esto vive fuera del bloqueo /api/-y-Supabase.
  if (url.hostname.endsWith('.supabase.co') && url.pathname.includes('/storage/v1/object/sign/trip-docs/')) {
    event.respondWith(cacheFirstIgnoreQuery(request, DOC_CACHE, 200))
    return
  }

  if (isNeverCache(request.url)) return // red directa siempre, sin excepción
  if (url.origin !== self.location.origin) return // recursos de terceros: sin tocar

  // Navegaciones de PÁGINA COMPLETA (mode: 'navigate') — network-first con
  // fallback a caché. Las RSC-fetch internas de Next (soft-nav de
  // router.push/replace, mismo pathname pero payload interno distinto al de
  // una navegación completa) NO llegan aquí con mode:'navigate' — se dejan
  // pasar sin tocar a propósito: cachearlas mal podría servir un payload que
  // rompe la hidratación de React. Ver app/launch/page.tsx para la red de
  // seguridad que fuerza una navegación completa si el soft-nav no llega.
  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigate(request))
    return
  }

  // Assets de Next con hash de contenido en la URL — inmutables, cache-first
  // de por vida (si cambia el contenido, cambia la URL).
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request, STATIC_CACHE, 200))
    return
  }

  // Resto de GETs same-origin (iconos, manifest, imágenes propias, fuentes
  // servidas por next/font) — stale-while-revalidate: responde YA con lo que
  // haya en caché si existe, y de fondo refresca para la próxima vez.
  event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE, 100))
})

async function networkFirstNavigate(request) {
  try {
    const res = await fetch(request)
    if (res && res.ok) {
      const cache = await caches.open(SHELL_CACHE)
      cache.put(request, res.clone())
    }
    return res
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true })
    if (cached) return cached
    // Sin red y sin nada cacheado de esta página todavía — pantalla honesta
    // en vez de un error del navegador o una pantalla en blanco.
    return new Response(OFFLINE_FALLBACK_HTML, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }
}

async function cacheFirst(request, cacheName, maxEntries) {
  const cached = await caches.match(request)
  if (cached) return cached
  try {
    const res = await fetch(request)
    if (res && res.ok) {
      const cache = await caches.open(cacheName)
      cache.put(request, res.clone())
      trimCache(cacheName, maxEntries)
    }
    return res
  } catch {
    return cached || Response.error()
  }
}

// Ronda R (R3) — como cacheFirst, pero la clave de caché es la URL SIN query
// string. Hace falta para las URLs firmadas de Storage: la firma (?token=…)
// cambia en cada carga de la lista, así que la URL completa nunca repite —
// sin esto, cada visionado sería SIEMPRE un miss aunque el archivo ya
// estuviera cacheado.
async function cacheFirstIgnoreQuery(request, cacheName, maxEntries) {
  const key = request.url.split('?')[0]
  const cache = await caches.open(cacheName)
  const cached = await cache.match(key)
  if (cached) return cached
  try {
    const res = await fetch(request)
    if (res && res.ok) {
      cache.put(key, res.clone())
      trimCache(cacheName, maxEntries)
    }
    return res
  } catch {
    return cached || Response.error()
  }
}

async function staleWhileRevalidate(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then((res) => {
      if (res && res.ok) {
        cache.put(request, res.clone())
        trimCache(cacheName, maxEntries)
      }
      return res
    })
    .catch(() => undefined)
  return cached || (await network) || Response.error()
}

// LRU aproximado: Cache API conserva el orden de inserción, así que borrar
// desde el principio hasta caber en maxEntries basta sin llevar timestamps.
async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  if (keys.length <= maxEntries) return
  await Promise.all(keys.slice(0, keys.length - maxEntries).map((k) => cache.delete(k)))
}

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tabi — Sin conexión</title>
<style>
  body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;
    justify-content:center;gap:16px;background:#0F0D0B;color:#F2EDE9;
    font-family:-apple-system,system-ui,sans-serif;text-align:center;padding:24px}
  p{font-size:15px;color:#A89E94;max-width:280px;line-height:1.5;margin:0}
</style></head>
<body><p>Sin conexión — abre Tabi una vez con internet para guardar tu plan y poder verlo sin red.</p></body>
</html>`
