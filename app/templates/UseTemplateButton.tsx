'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { cloneTrip } from '@/app/actions/trips'

export function UseTemplateButton({ tripId }: { tripId: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function handleClick() {
    startTransition(async () => {
      try {
        await cloneTrip(tripId)
      } catch (e: any) {
        if (e?.message?.includes('autenticado')) {
          router.push(`/auth/login?next=/templates`)
        } else {
          toast.error(e?.message ?? 'Error al clonar plantilla')
        }
      }
    })
  }

  return (
    <button
      onClick={handleClick}
      disabled={pending}
      className="w-full py-2 bg-brand-400 hover:bg-brand-500 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-60"
    >
      {pending ? 'Clonando…' : 'Usar esta plantilla'}
    </button>
  )
}
