'use client'
import { useState, useEffect } from 'react'
import { X, Check } from 'lucide-react'
import { useTripCreate } from '@/lib/context/TripCreateContext'

const STORAGE_KEY = 'tabi:onboarding'

type StepId = 'create' | 'invite' | 'templates'

const STEPS: Array<{ id: StepId; label: string }> = [
  { id: 'create',    label: 'Crea tu primer viaje' },
  { id: 'invite',    label: 'Invita a alguien a colaborar' },
  { id: 'templates', label: 'Explora plantillas de rutas' },
]

interface Stored { dismissed?: boolean; done?: StepId[] }

interface Props {
  tripCount: number
  firstTripId?: string
}

export function OnboardingBanner({ tripCount, firstTripId }: Props) {
  const { openCreateModal } = useTripCreate()
  // Render nothing until we've read localStorage, to avoid flashing a banner
  // the user already dismissed.
  const [hydrated, setHydrated]     = useState(false)
  const [dismissed, setDismissed]   = useState(false)
  const [manualDone, setManualDone] = useState<StepId[]>([])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const v: Stored = JSON.parse(raw)
        setDismissed(Boolean(v.dismissed))
        setManualDone(Array.isArray(v.done) ? v.done : [])
      }
    } catch { /* ignore */ }
    setHydrated(true)
  }, [])

  const persist = (next: Stored) => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }

  const dismiss = () => {
    setDismissed(true)
    persist({ dismissed: true, done: manualDone })
  }

  const markDone = (id: StepId) => {
    setManualDone(prev => {
      if (prev.includes(id)) return prev
      const next = [...prev, id]
      persist({ dismissed, done: next })
      return next
    })
  }

  // "create" auto-completes once the user has a trip; the rest check off when tapped.
  const isDone = (id: StepId) => (id === 'create' && tripCount > 0) || manualDone.includes(id)
  const completedCount = STEPS.filter(s => isDone(s.id)).length

  if (!hydrated || dismissed || tripCount >= 2) return null
  if (completedCount >= STEPS.length) return null

  const inviteHref = firstTripId ? `/trips/${firstTripId}#people` : undefined

  return (
    <div className="bg-surface rounded-2xl border border-brand-400/20 shadow-card p-5 relative">
      <button
        onClick={dismiss}
        className="absolute top-4 right-4 text-ink-faint hover:text-ink transition-colors"
        aria-label="Cerrar"
      >
        <X size={14} />
      </button>

      <p className="text-[10px] font-semibold text-brand-400 uppercase tracking-widest mb-1">Primeros pasos</p>
      <p className="text-sm font-semibold text-ink mb-4">Empieza a sacar partido a Tabi</p>

      <div className="space-y-2.5">
        {STEPS.map(step => {
          const done = isDone(step.id)
          const baseText = `text-sm text-left transition-colors ${done ? 'text-ink-muted line-through' : 'text-ink hover:text-brand-400 font-medium'}`
          return (
            <div key={step.id} className={`flex items-center gap-3 ${done ? 'opacity-50' : ''}`}>
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${done ? 'border-brand-400 bg-brand-400' : 'border-ink/[0.15]'}`}>
                {done && <Check size={10} className="text-white" strokeWidth={3} />}
              </div>

              {step.id === 'create' ? (
                <button onClick={done ? undefined : openCreateModal} disabled={done} className={baseText}>
                  {step.label}
                </button>
              ) : step.id === 'templates' ? (
                <a href="/templates" onClick={() => markDone('templates')} className={baseText}>
                  {step.label}
                </a>
              ) : inviteHref ? (
                <a href={inviteHref} onClick={() => markDone('invite')} className={baseText}>
                  {step.label}
                </a>
              ) : (
                // No trip yet → inviting isn't possible; nudge to create one first.
                <button onClick={openCreateModal} className={baseText}>
                  {step.label} <span className="text-ink-faint font-normal">· crea un viaje primero</span>
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* Progress bar */}
      <div className="mt-4 h-1 rounded-full bg-surface-subtle overflow-hidden">
        <div
          className="h-full rounded-full bg-brand-400 transition-all duration-500"
          style={{ width: `${(completedCount / STEPS.length) * 100}%` }}
        />
      </div>
      <p className="text-[10px] text-ink-faint mt-1.5">{completedCount}/{STEPS.length} completados</p>
    </div>
  )
}
