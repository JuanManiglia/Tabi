'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { acceptInvitation } from '@/app/actions/collaborators'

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
    <button
      onClick={handleAccept}
      disabled={loading}
      className="w-full flex items-center justify-center gap-2 py-3.5 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 disabled:opacity-60 transition-colors"
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {loading ? 'Aceptando…' : 'Aceptar invitación'}
    </button>
  )
}
