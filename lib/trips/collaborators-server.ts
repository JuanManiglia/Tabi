import { createClient } from '@/lib/supabase/server'
import { type Collaborator } from './collaborators'

export async function getTripCollaborators(tripId: string): Promise<Collaborator[]> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_collaborators')
    .select('*, users(name, avatar_url)')
    .eq('trip_id', tripId)
    .order('invited_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row: any) => ({
    ...row,
    display_name: row.users?.name ?? null,
    avatar_url:   row.users?.avatar_url   ?? null,
  })) as Collaborator[]
}

export interface InviteByToken {
  trip_id:    string
  trip_title: string
  role:       string
  status:     string
  expires:    string
}

export async function getInviteByToken(token: string): Promise<InviteByToken | null> {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('trip_collaborators')
    .select('trip_id, role, status, invite_expires, trips(title)')
    .eq('invite_token', token)
    .single()
  if (error || !data) return null
  return {
    trip_id:    data.trip_id,
    trip_title: data.trips?.title ?? 'Viaje',
    role:       data.role,
    status:     data.status,
    expires:    data.invite_expires,
  }
}
