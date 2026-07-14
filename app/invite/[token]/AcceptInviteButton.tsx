'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { acceptInvitation } from '@/app/actions/collaborators'
import { Button } from '@/components/ui/Button'

export function AcceptInviteButton({ token, tripId }: { token: string; tripId: string }) {
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const handleAccept = async () => {
    setLoading(true)
    try {
      await acceptInvitation(token)
      toast.success('¡Invitación aceptada! Bienvenido al viaje.')
      router.push(`/trips/${tripId}`)
    } catch (e: any) {
      toast.error(e?.message ?? 'No se pudo aceptar la invitación')
      setLoading(false)
    }
  }

  return (
    <Button variant="primary" size="lg" fullWidth loading={loading} onClick={handleAccept}>
      Aceptar invitación
    </Button>
  )
}
