'use client'
import { progressInLevel } from '@/lib/gamification/badges'

interface Props {
  xp: number
  level: number
  proUnlockUntil: string | null
}

export function LevelBlock({ xp, proUnlockUntil }: Props) {
  const { current, next, xpInLevel, xpToNext, pct } = progressInLevel(xp)

  const proActive = proUnlockUntil && new Date(proUnlockUntil) > new Date()
  const proDaysLeft = proActive
    ? Math.ceil((new Date(proUnlockUntil!).getTime() - Date.now()) / 86400000)
    : 0

  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] overflow-hidden shadow-card">
      {/* Header with level name and color */}
      <div className="px-4 pt-4 pb-3 flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-faint">Nivel {current.level}</p>
          <p className="font-display text-[17px] font-semibold text-ink leading-tight truncate" style={{ color: current.color }}>
            {current.name}
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-[11px] text-ink-faint">XP</p>
          <p className="font-display text-[17px] font-semibold text-ink tabular-nums">{xp.toLocaleString('es-ES')}</p>
        </div>
      </div>

      {/* Progress bar to next level */}
      <div className="px-4 pb-3">
        {next ? (
          <>
            <div className="h-1.5 bg-ink/[0.06] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${pct}%`, background: current.color }}
              />
            </div>
            <div className="flex items-center justify-between text-[10.5px] text-ink-faint mt-1.5">
              <span className="tabular-nums">{xpInLevel.toLocaleString('es-ES')}/{xpToNext.toLocaleString('es-ES')}</span>
              <span>Próximo: <span className="text-ink-muted">{next.name}</span></span>
            </div>
          </>
        ) : (
          <p className="text-[11px] text-ink-faint">¡Has alcanzado el nivel máximo!</p>
        )}
      </div>

      {/* Pro unlock indicator */}
      {proActive && (
        <div className="border-t border-ink/[0.06] bg-brand-400/[0.06] px-4 py-2.5 flex items-center justify-between">
          <p className="text-[11.5px] text-ink-muted">
            <span className="font-semibold text-brand-400">Tabi Pro</span> activo por logros
          </p>
          <p className="text-[11.5px] font-semibold text-brand-400 tabular-nums">
            {proDaysLeft} {proDaysLeft === 1 ? 'día' : 'días'}
          </p>
        </div>
      )}
    </div>
  )
}
