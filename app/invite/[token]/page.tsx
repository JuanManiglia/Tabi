import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getInviteByToken } from '@/lib/trips/collaborators-server'
import { acceptInvitation } from '@/app/actions/collaborators'
import { AcceptInviteButton } from './AcceptInviteButton'

const ROLE_LABEL: Record<string, string> = {
  viewer: 'ver el viaje',
  editor: 'editar el viaje',
  admin:  'administrar el viaje',
}

export default async function InvitePage({ params }: { params: { token: string } }) {
  const invite = await getInviteByToken(params.token)

  if (!invite) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center p-6">
        <div className="bg-surface rounded-3xl shadow-card p-8 max-w-sm w-full text-center">
          <div className="text-4xl mb-4">🔗</div>
          <p className="font-display font-bold text-display-xs text-ink mb-2">Enlace no válido</p>
          <p className="text-sm text-ink-muted">Esta invitación no existe o ha expirado.</p>
        </div>
      </div>
    )
  }

  const expired = new Date(invite.expires) < new Date()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const loginUrl = `/login?redirect=/invite/${params.token}`

  return (
    <div className="min-h-screen bg-surface-muted flex items-center justify-center p-6">
      <div className="bg-surface rounded-3xl shadow-card p-8 max-w-sm w-full text-center space-y-4">

        {/* Logo */}
        <div className="w-12 h-12 rounded-2xl bg-brand-400 flex items-center justify-center mx-auto mb-2">
          <span className="text-white font-bold text-lg">旅</span>
        </div>

        <div>
          <p className="text-xs font-semibold text-ink-faint uppercase tracking-widest mb-2">Invitación a Tabi</p>
          <p className="font-display font-bold text-display-xs text-ink leading-tight">{invite.trip_title}</p>
          <p className="text-sm text-ink-muted mt-2">
            Te invitan a <span className="font-semibold text-ink">{ROLE_LABEL[invite.role] ?? invite.role}</span>.
          </p>
        </div>

        {expired ? (
          <div className="bg-red-50 text-red-700 rounded-2xl px-4 py-3 text-sm font-medium">
            Esta invitación ha expirado. Pide al propietario que te envíe un nuevo enlace.
          </div>
        ) : invite.status === 'accepted' ? (
          <div className="bg-emerald-50 text-emerald-700 rounded-2xl px-4 py-3 text-sm font-medium">
            Ya eres colaborador de este viaje.
          </div>
        ) : !user ? (
          <a
            href={loginUrl}
            className="block w-full py-3.5 bg-brand-400 text-white font-semibold rounded-2xl hover:bg-brand-500 transition-colors text-center"
          >
            Iniciar sesión para aceptar
          </a>
        ) : (
          <AcceptInviteButton token={params.token} tripId={invite.trip_id} />
        )}
      </div>
    </div>
  )
}
