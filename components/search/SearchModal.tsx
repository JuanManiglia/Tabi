'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X, MapPin, Calendar, ArrowRight } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useSearch } from '@/lib/context/SearchContext'
import { getSearchableTrips, type TripSearchResult } from '@/app/actions/search'

function formatDate(d: string | null) {
  if (!d) return null
  return new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
}

function match(trip: TripSearchResult, q: string): boolean {
  const lower = q.toLowerCase()
  if (trip.title.toLowerCase().includes(lower)) return true
  return trip.destinations.some(
    d => d.city.toLowerCase().includes(lower) || d.country.toLowerCase().includes(lower)
  )
}

export function SearchModal() {
  const { open, setOpen } = useSearch()
  const [query, setQuery]     = useState('')
  const [trips, setTrips]     = useState<TripSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive]   = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const router   = useRouter()

  // Load trips when modal opens
  useEffect(() => {
    if (!open) { setQuery(''); setActive(0); return }
    setLoading(true)
    getSearchableTrips().then(data => { setTrips(data); setLoading(false) })
    setTimeout(() => inputRef.current?.focus(), 50)
  }, [open])

  // Global ⌘K / Ctrl+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setOpen(true)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [setOpen])

  const results = query.trim() ? trips.filter(t => match(t, query)) : trips.slice(0, 6)

  const navigate = useCallback((id: string) => {
    setOpen(false)
    router.push(`/trips/${id}`)
  }, [router, setOpen])

  // Keyboard nav inside results
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, results.length - 1)) }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(i => Math.max(i - 1, 0)) }
    if (e.key === 'Enter' && results[active]) navigate(results[active].id)
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: 'linear' }}
            className="fixed inset-0 bg-ink/30 backdrop-blur-sm z-[100]"
            onClick={() => setOpen(false)}
          />

          {/* Modal — enter slow, exit fast (asymmetric) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="fixed top-[10vh] left-1/2 -translate-x-1/2 w-full max-w-lg z-[101] px-4"
            style={{ transformOrigin: 'top center' }}
          >
            <div className="bg-surface rounded-2xl shadow-modal border border-ink/[0.08] overflow-hidden">
              {/* Search input */}
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-ink/[0.06]">
                <Search size={16} className="text-ink-faint flex-shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={e => { setQuery(e.target.value); setActive(0) }}
                  onKeyDown={handleKeyDown}
                  placeholder="Buscar viajes y destinos…"
                  className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-faint outline-none"
                />
                {query && (
                  <button onClick={() => setQuery('')} className="text-ink-faint hover:text-ink transition-colors">
                    <X size={14} />
                  </button>
                )}
                <kbd className="hidden sm:flex items-center gap-0.5 text-[10px] text-ink-faint border border-ink/[0.1] rounded px-1.5 py-0.5 font-mono">
                  Esc
                </kbd>
              </div>

              {/* Results */}
              <div className="max-h-[60vh] overflow-y-auto py-2">
                {loading && (
                  <div className="flex items-center gap-2 px-4 py-3 text-xs text-ink-muted">
                    <div className="w-3 h-3 rounded-full border-2 border-brand-400 border-t-transparent animate-spin" />
                    Buscando…
                  </div>
                )}

                {!loading && results.length === 0 && (
                  <div className="px-4 py-8 text-center text-sm text-ink-muted">
                    {query ? `Sin resultados para "${query}"` : 'No tienes viajes todavía'}
                  </div>
                )}

                {!loading && results.length > 0 && (
                  <>
                    {!query && (
                      <p className="px-4 py-1.5 text-[10px] font-semibold text-ink-faint uppercase tracking-widest">
                        Recientes
                      </p>
                    )}
                    {results.map((trip, i) => (
                      <button
                        key={trip.id}
                        onClick={() => navigate(trip.id)}
                        onMouseEnter={() => setActive(i)}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                          i === active ? 'bg-brand-50 dark:bg-brand-950/20' : 'hover:bg-surface-subtle'
                        }`}
                      >
                        {/* Cover thumbnail */}
                        <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-surface-subtle">
                          {trip.cover_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={trip.cover_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-base">✈️</div>
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">{trip.title}</p>
                          <div className="flex items-center gap-3 mt-0.5">
                            {trip.destinations.length > 0 && (
                              <span className="flex items-center gap-1 text-[11px] text-ink-muted truncate">
                                <MapPin size={10} />
                                {trip.destinations.map(d => d.city).filter(Boolean).join(', ')}
                              </span>
                            )}
                            {trip.start_date && (
                              <span className="flex items-center gap-1 text-[11px] text-ink-faint">
                                <Calendar size={10} />
                                {formatDate(trip.start_date)}
                              </span>
                            )}
                          </div>
                        </div>

                        <ArrowRight size={14} className={`flex-shrink-0 transition-colors ${i === active ? 'text-brand-400' : 'text-ink-faint'}`} />
                      </button>
                    ))}
                  </>
                )}
              </div>

              {/* Footer hint */}
              <div className="px-4 py-2.5 border-t border-ink/[0.06] flex items-center gap-4 text-[10px] text-ink-faint">
                <span className="flex items-center gap-1"><kbd className="font-mono border border-ink/[0.1] rounded px-1">↑↓</kbd> navegar</span>
                <span className="flex items-center gap-1"><kbd className="font-mono border border-ink/[0.1] rounded px-1">↵</kbd> abrir</span>
                <span className="flex items-center gap-1"><kbd className="font-mono border border-ink/[0.1] rounded px-1">Esc</kbd> cerrar</span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
