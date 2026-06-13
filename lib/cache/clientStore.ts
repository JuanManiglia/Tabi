// Generic localStorage-backed cache with TTL + namespacing. SSR-safe.
//
// Used to avoid re-calling billed Google APIs (Directions, Place Details,
// Nearby Search) for data that does not change between sessions. A walking
// route between two fixed points, or a place's rating/photos, is effectively
// static — caching it on the device means re-opening a trip costs nothing.

type Entry<T> = { v: T; e: number } // value + expiry (epoch ms)

const PREFIX = 'tabi:cache:'

function fullKey(ns: string, key: string): string {
  return `${PREFIX}${ns}:${key}`
}

export function cacheGet<T>(ns: string, key: string): T | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(fullKey(ns, key))
    if (!raw) return null
    const entry = JSON.parse(raw) as Entry<T>
    if (!entry || typeof entry.e !== 'number' || entry.e < Date.now()) {
      window.localStorage.removeItem(fullKey(ns, key))
      return null
    }
    return entry.v
  } catch {
    return null
  }
}

export function cacheSet<T>(ns: string, key: string, value: T, ttlMs: number): void {
  if (typeof window === 'undefined') return
  const k = fullKey(ns, key)
  const payload = JSON.stringify({ v: value, e: Date.now() + ttlMs } satisfies Entry<T>)
  try {
    window.localStorage.setItem(k, payload)
  } catch {
    // Quota exceeded — drop our own cached entries and retry once.
    try {
      evictNamespace(PREFIX)
      window.localStorage.setItem(k, payload)
    } catch {
      /* give up silently — caching is best-effort */
    }
  }
}

/** Remove every key under a prefix. Best-effort; never throws. */
function evictNamespace(prefix: string): void {
  try {
    const toDelete: string[] = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(prefix)) toDelete.push(key)
    }
    toDelete.forEach(k => window.localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}
