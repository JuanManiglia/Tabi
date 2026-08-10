'use client'
import { cn } from '@/lib/utils'
import { type BudgetMember } from '@/lib/trips/budget'

// "Es un gasto de…" (Ronda O) — tarjetas-avatar seleccionables para atribuir
// un gasto NO compartido a un miembro concreto del viaje. Compartido por
// CostEditor (hospedaje/transporte/reservas) y ExpenseSheet (lugares) para
// que el picker se vea y se comporte IGUAL en los dos sitios. Solo tiene
// sentido con 2+ miembros — con uno solo no hay nada que elegir.

interface Props {
  members: BudgetMember[]
  /** Miembro seleccionado ahora mismo — ya resuelto (paid_by ?? ownerId, o
   *  el viewer si es un gasto nuevo). El llamador decide el default. */
  value: string | null
  onChange: (memberId: string) => void
}

export function PaidBySelector({ members, value, onChange }: Props) {
  if (members.length < 2) return null
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-ink-faint px-0.5">Es un gasto de…</p>
      <div className="flex gap-2 flex-wrap">
        {members.map(m => {
          const active = m.id === value
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange(m.id)}
              title={m.name}
              className={cn(
                'flex flex-col items-center gap-1 w-[60px] py-1.5 rounded-xl border-2 transition-colors',
                active ? 'border-brand-400 bg-brand-50 dark:bg-brand-400/10' : 'border-transparent hover:bg-surface',
              )}
            >
              <MemberAvatar member={m} active={active} />
              <span className={cn('text-[10.5px] font-medium truncate max-w-full', active ? 'text-brand-500' : 'text-ink-faint')}>
                {m.name}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function MemberAvatar({ member, active }: { member: BudgetMember; active: boolean }) {
  if (member.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={member.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={cn('w-9 h-9 rounded-full object-cover ring-2', active ? 'ring-brand-400' : 'ring-transparent')}
      />
    )
  }
  return (
    <div className={cn(
      'w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold ring-2',
      active ? 'bg-brand-400 text-white ring-brand-400' : 'bg-ink/[0.08] text-ink-muted ring-transparent',
    )}>
      {member.name.slice(0, 1).toUpperCase()}
    </div>
  )
}
