// Analytics mínimo sobre la API de captura de PostHog — sin posthog-js:
// cero dependencias, cero scripts remotos, ~1 KB. Un evento = un POST
// (sendBeacon, no bloquea la navegación). Si NEXT_PUBLIC_POSTHOG_KEY no
// existe, todo es un no-op: se puede desplegar antes de crear la cuenta.

const KEY  = process.env.NEXT_PUBLIC_POSTHOG_KEY
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com'

const DID_KEY = 'tabi:did'

/** distinct_id: el user id de Supabase si hay sesión; si no, un uuid anónimo del dispositivo. */
let userId: string | null = null

function anonId(): string {
  try {
    let id = window.localStorage.getItem(DID_KEY)
    if (!id) {
      id = crypto.randomUUID()
      window.localStorage.setItem(DID_KEY, id)
    }
    return id
  } catch {
    return 'anon'
  }
}

export function identify(id: string | null): void {
  userId = id
}

export function track(event: string, props: Record<string, unknown> = {}): void {
  if (!KEY || typeof window === 'undefined') return
  try {
    const payload = JSON.stringify({
      api_key:     KEY,
      event,
      distinct_id: userId ?? anonId(),
      timestamp:   new Date().toISOString(),
      properties: {
        $current_url: window.location.href,
        $pathname:    window.location.pathname,
        ...props,
      },
    })
    const url  = `${HOST}/capture/`
    const blob = new Blob([payload], { type: 'application/json' })
    if (!navigator.sendBeacon?.(url, blob)) {
      fetch(url, { method: 'POST', body: payload, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
    }
  } catch { /* analytics nunca debe romper la app */ }
}

export function trackPageview(): void {
  track('$pageview')
}
