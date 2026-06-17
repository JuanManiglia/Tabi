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
  // SECURITY DEFINER RPC: a fresh invitee (logged out or a different account)
  // can't read the invite row under RLS, so look it up by token here.
  const { data, error } = await (supabase as any).rpc('get_invite_by_token', { p_token: token })
  const row = Array.isArray(data) ? data[0] : data
  if (error || !row) return null
  return {
    trip_id:    row.trip_id,
    trip_title: row.trip_title ?? 'Viaje',
    role:       row.role,
    status:     row.status,
    expires:    row.expires,
  }
}
