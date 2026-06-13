// Tiny in-memory TTL cache for server actions / route handlers.
//
// Survives only for the lifetime of a warm serverless instance, so it does NOT
// replace the durable client-side cache — but it cheaply deduplicates bursts
// and repeated calls (e.g. the same place pair requested by every viewer of a
// shared trip, or the same autocomplete prefix) before they hit a billed
// Google API.

type Rec<T> = { v: T; e: number }

export interface Memo<T> {
  get(key: string): T | undefined
  set(key: string, value: T): void
}

export function createMemo<T>(ttlMs: number, max = 1000): Memo<T> {
  const store = new Map<string, Rec<T>>()
  return {
    get(key) {
      const rec = store.get(key)
      if (!rec) return undefined
      if (rec.e < Date.now()) {
        store.delete(key)
        return undefined
      }
      return rec.v
    },
    set(key, value) {
      // Crude bound: when full, drop the oldest insertion (Map preserves order).
      if (store.size >= max) {
        const oldest = store.keys().next().value
        if (oldest !== undefined) store.delete(oldest)
      }
      store.set(key, { v: value, e: Date.now() + ttlMs })
    },
  }
}

/**
 * Wrap an async producer with memoisation. Concurrent calls for the same key
 * share one in-flight promise so a burst of identical requests makes a single
 * API call.
 */
export function memoized<T>(memo: Memo<T>) {
  const inflight = new Map<string, Promise<T>>()
  return async (key: string, produce: () => Promise<T>): Promise<T> => {
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    const pending = inflight.get(key)
    if (pending) return pending
    const p = (async () => {
      try {
        const value = await produce()
        memo.set(key, value)
        return value
      } finally {
        inflight.delete(key)
      }
    })()
    inflight.set(key, p)
    return p
  }
}
