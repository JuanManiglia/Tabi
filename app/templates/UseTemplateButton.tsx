'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { cloneTrip } from '@/app/actions/trips'
import { Button } from '@/components/ui/Button'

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
    <Button variant="primary" size="sm" fullWidth loading={pending} onClick={handleClick}>
      Usar esta plantilla
    </Button>
  )
}
