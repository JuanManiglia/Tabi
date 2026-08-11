'use client'
import { ThumbsUp, ThumbsDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type VoteSummary } from '@/app/actions/social'

// Ronda Q (Q5) — reacciones visibles de place_votes (migración 028). El
// esquema real es un voto BINARIO por persona (-1/1, ver 028_place_social.sql
// y VoteSummary en app/actions/social.ts) — no hay una dimensión de "❤️"
// independiente que contar, así que en vez de fabricar un segundo contador sin
// dato real detrás, la fila muestra los DOS tipos que sí existen: 👍 y 👎
// (ThumbsUp/ThumbsDown, nunca emoji-como-icono). Opinar no muta el plan
// (D6) — el lector también puede tocar esto.

interface Props {
  summary?: VoteSummary
  onVote: (value: -1 | 0 | 1) => void
  /** 'sm' = tarjetas del sheet (más compacta); 'md' = ficha rica. */
  size?: 'sm' | 'md'
}

export function ReactionRow({ summary, onVote, size = 'md' }: Props) {
  const up   = summary?.up ?? 0
  const down = summary?.down ?? 0
  const mine = summary?.mine ?? 0
  const iconSize = size === 'sm' ? 12 : 13
  const pad  = size === 'sm' ? 'px-2 py-1' : 'px-2.5 py-1.5'
  const text = size === 'sm' ? 'text-[12px]' : 'text-[13px]'
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onVote(mine === 1 ? 0 : 1) }}
        aria-pressed={mine === 1}
        aria-label="Me gusta este lugar"
        title="Me gusta"
        className={cn(
          'inline-flex items-center gap-1 rounded-lg font-semibold transition-colors',
          pad, text,
          mine === 1 ? 'bg-brand-400 text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
        )}
      >
        <ThumbsUp size={iconSize} strokeWidth={2.5} fill={mine === 1 ? 'currentColor' : 'none'} />
        {up > 0 && <span className="tabular-nums">{up}</span>}
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onVote(mine === -1 ? 0 : -1) }}
        aria-pressed={mine === -1}
        aria-label="No me gusta este lugar"
        title="No me gusta"
        className={cn(
          'inline-flex items-center gap-1 rounded-lg font-semibold transition-colors',
          pad, text,
          mine === -1 ? 'bg-ink text-white' : 'bg-surface-subtle text-ink-muted hover:text-ink',
        )}
      >
        <ThumbsDown size={iconSize} strokeWidth={2.5} fill={mine === -1 ? 'currentColor' : 'none'} />
        {down > 0 && <span className="tabular-nums">{down}</span>}
      </button>
    </div>
  )
}
