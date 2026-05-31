'use client'
import { useState } from 'react'
import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { BADGE_LIST, type BadgeId } from '@/lib/gamification/badges'

interface Props {
  earned: BadgeId[]
}

export function BadgesShelf({ earned }: Props) {
  const [showAll, setShowAll] = useState(false)
  const earnedSet = new Set(earned)
  const earnedFirst = [...BADGE_LIST].sort((a, b) => {
    const aE = earnedSet.has(a.id) ? 0 : 1
    const bE = earnedSet.has(b.id) ? 0 : 1
    return aE - bE
  })

  const visible = showAll ? earnedFirst : earnedFirst.slice(0, 6)

  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] overflow-hidden shadow-card">
      <div className="flex items-baseline justify-between px-4 pt-4 pb-3">
        <div>
          <p className="font-display text-[15px] font-semibold text-ink">Logros</p>
          <p className="text-[11.5px] text-ink-faint mt-0.5">
            {earned.length}/{BADGE_LIST.length} desbloqueados
          </p>
        </div>
        {BADGE_LIST.length > 6 && (
          <button
            onClick={() => setShowAll(v => !v)}
            className="text-[11.5px] font-medium text-brand-400 hover:text-brand-500 transition-colors"
          >
            {showAll ? 'Ver menos' : 'Ver todos'}
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 px-3 pb-4">
        {visible.map(b => {
          const has = earnedSet.has(b.id)
          const Icon = b.icon
          return (
            <div
              key={b.id}
              className={cn(
                'flex flex-col items-center text-center px-2 py-3 rounded-xl transition-colors',
                has ? 'bg-surface-subtle/60 hover:bg-surface-subtle' : 'bg-surface-subtle/30 opacity-60',
              )}
              title={`${b.name} — ${b.description}`}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center mb-1.5 relative"
                style={{ background: has ? b.color : '#9ca3af18' }}
              >
                {has ? (
                  <Icon size={18} className="text-white" strokeWidth={2.2} />
                ) : (
                  <>
                    <Icon size={18} className="text-ink-faint/40" strokeWidth={2} />
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-surface flex items-center justify-center border border-ink/[0.10]">
                      <Lock size={8} className="text-ink-faint" />
                    </span>
                  </>
                )}
              </div>
              <p className={cn('text-[10.5px] font-semibold leading-tight line-clamp-2', has ? 'text-ink' : 'text-ink-faint')}>
                {b.name}
              </p>
              {has ? (
                <p className="text-[9.5px] text-ink-faint/70 line-clamp-2 leading-tight mt-0.5">
                  {b.description}
                </p>
              ) : (
                <p className="text-[9.5px] text-ink-faint/60 mt-0.5">Por desbloquear</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
