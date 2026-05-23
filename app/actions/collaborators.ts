'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { type CollaboratorRole, type Collaborator } from '@/lib/trips/collaborators'

export async function inviteCollaborator(
  tripId: string,
  email: string,
  role: CollaboratorRole,
): Promise<Collaborator> {
  const supabase = await createClient()
  const sb = supabase as any

  // Verify current user owns or admins this trip
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  // Check for existing invite to the same email
  const { data: existing } = await sb
    .from('trip_collaborators')
    .select('id, status')
    .eq('trip_id', tripId)
    .eq('email', email.toLowerCase().trim())
    .maybeSingle()

  if (existing?.status === 'accepted') throw new Error('Ya es colaborador')

  let row: any
  if (existing) {
    // Refresh token + expiry for an existing pending invite
    const { data, error } = await sb
      .from('trip_collaborators')
      .update({ role, invite_expires: new Date(Date.now() + 7 * 86400_000).toISOString() })
      .eq('id', existing.id)
      .select('*, users(name, avatar_url)')
      .single()
    if (error) throw error
    row = data
  } else {
    const { data, error } = await sb
      .from('trip_collaborators')
      .insert({ trip_id: tripId, email: email.toLowerCase().trim(), role })
      .select('*, users(name, avatar_url)')
      .single()
    if (error) throw error
    row = data
  }

  revalidatePath(`/trips/${tripId}`)
  return {
    ...row,
    display_name: row.users?.name ?? null,
    avatar_url:   row.users?.avatar_url   ?? null,
  } as Collaborator
}

export async function createQrInvite(
  tripId: string,
  role: CollaboratorRole,
): Promise<Collaborator> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data, error } = await sb
    .from('trip_collaborators')
    .insert({ trip_id: tripId, email: null, role, invite_expires: new Date(Date.now() + 30 * 86400_000).toISOString() })
    .select('*, users(name, avatar_url)')
    .single()
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
  return { ...data, display_name: null, avatar_url: null } as Collaborator
}

export async function removeCollaborator(collaboratorId: string, tripId: string): Promise<void> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('trip_collaborators')
    .delete()
    .eq('id', collaboratorId)
    .eq('trip_id', tripId)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

export async function acceptInvitation(token: string): Promise<{ tripId: string }> {
  const supabase = await createClient()
  const sb = supabase as any

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Debes iniciar sesión para aceptar la invitación')

  const { data: invite, error: fetchErr } = await sb
    .from('trip_collaborators')
    .select('id, trip_id, status, invite_expires')
    .eq('invite_token', token)
    .single()

  if (fetchErr || !invite) throw new Error('Invitación no encontrada')
  if (invite.status === 'accepted') return { tripId: invite.trip_id }
  if (new Date(invite.invite_expires) < new Date()) throw new Error('La invitación ha expirado')

  const { error: updateErr } = await sb
    .from('trip_collaborators')
    .update({ user_id: user.id, status: 'accepted', accepted_at: new Date().toISOString() })
    .eq('id', invite.id)

  if (updateErr) throw updateErr
  revalidatePath(`/trips/${invite.trip_id}`)
  return { tripId: invite.trip_id }
}
