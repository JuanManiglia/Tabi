'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Heart } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { toggleTemplateLike } from '@/app/actions/templates'
import { track } from '@/lib/analytics'

export function TemplateLikeButton({ tripId, initialCount, initialLiked }: {
  tripId: string
  initialCount: number
  initialLiked: boolean
}) {
  const router = useRouter()
  const [liked, setLiked] = useState(initialLiked)
  const [count, setCount] = useState(initialCount)
  const [busy,  setBusy]  = useState(false)

  const toggle = async () => {
    if (busy) return
    setBusy(true)
    // Optimista; se corrige con la respuesta real
    setLiked(!liked)
    setCount(c => c + (liked ? -1 : 1))
    const res = await toggleTemplateLike(tripId)
    setBusy(false)
    if (res === null) {
      setLiked(liked)
      setCount(c => c + (liked ? 1 : -1))
      toast('Inicia sesión para guardar tus plantillas favoritas')
      router.push('/login')
      return
    }
    setLiked(res.liked)
    setCount(res.count)
    if (res.liked) track('template_liked')
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      aria-pressed={liked}
      title={liked ? 'Quitar de favoritos' : 'Guardar en favoritos'}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors',
        liked
          ? 'bg-brand-400/10 border-brand-400/30 text-brand-500'
          : 'bg-surface border-ink/[0.1] text-ink-muted hover:text-brand-500 hover:border-brand-400/30',
      )}
    >
      <Heart size={13} className={liked ? 'fill-current' : ''} />
      <span className="tabular-nums">{count}</span>
    </button>
  )
}
