'use client'
import { useState } from 'react'
import { X, Check } from 'lucide-react'
import { useTripCreate } from '@/lib/context/TripCreateContext'

const steps = [
  { id: 'create', label: 'Crea tu primer viaje', action: 'create' as const },
  { id: 'invite', label: 'Invita a alguien a colaborar', action: 'link' as const, href: 'people' },
  { id: 'templates', label: 'Explora plantillas de rutas', action: 'link' as const, href: '/templates' },
]

interface Props {
  tripCount: number
}

export function OnboardingBanner({ tripCount }: Props) {
  const { openCreateModal } = useTripCreate()
  const [dismissed, setDismissed] = useState(false)

  if (dismissed || tripCount >= 2) return null

  const completed = [tripCount > 0 && 'create'].filter(Boolean) as string[]

  return (
    <div className="bg-surface rounded-2xl border border-brand-400/20 shadow-card p-5 relative">
      <button
        onClick={() => setDismissed(true)}
        className="absolute top-4 right-4 text-ink-faint hover:text-ink transition-colors"
        aria-label="Cerrar"
      >
        <X size={14} />
      </button>

      <p className="text-[10px] font-semibold text-brand-400 uppercase tracking-widest mb-1">Primeros pasos</p>
      <p className="text-sm font-semibold text-ink mb-4">Empieza a sacar partido a Tabi</p>

      <div className="space-y-2.5">
        {steps.map(step => {
          const done = completed.includes(step.id)
          return (
            <div key={step.id} className={`flex items-center gap-3 ${done ? 'opacity-50' : ''}`}>
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${done ? 'border-brand-400 bg-brand-400' : 'border-ink/[0.15]'}`}>
                {done && <Check size={10} className="text-white" strokeWidth={3} />}
              </div>
              {step.action === 'create' ? (
                <button
                  onClick={done ? undefined : openCreateModal}
                  disabled={done}
                  className={`text-sm text-left transition-colors ${done ? 'text-ink-muted line-through' : 'text-ink hover:text-brand-400 font-medium'}`}
                >
                  {step.label}
                </button>
              ) : (
                <a
                  href={step.href}
                  className={`text-sm transition-colors ${done ? 'text-ink-muted line-through' : 'text-ink hover:text-brand-400 font-medium'}`}
                >
                  {step.label}
                </a>
              )}
            </div>
          )
        })}
      </div>

      {/* Progress bar */}
      <div className="mt-4 h-1 rounded-full bg-surface-subtle overflow-hidden">
        <div
          className="h-full rounded-full bg-brand-400 transition-all duration-500"
          style={{ width: `${(completed.length / steps.length) * 100}%` }}
        />
      </div>
      <p className="text-[10px] text-ink-faint mt-1.5">{completed.length}/{steps.length} completados</p>
    </div>
  )
}
