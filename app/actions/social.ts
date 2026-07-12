'use server'
import { createClient } from '@/lib/supabase/server'

// Votos y comentarios por lugar — ver supabase/migrations/028_place_social.sql.
// Cast (sb as any): tablas nuevas fuera de los tipos generados.

export type VoteSummary = { up: number; down: number; mine: -1 | 0 | 1 }

export type TripSocial = {
  /** false cuando la migración 028 no está aplicada (o sin sesión). */
  available: boolean
  votes: Record<string, VoteSummary>
  commentCounts: Record<string, number>
}

export async function getTripSocial(tripId: string): Promise<TripSocial> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { available: false, votes: {}, commentCounts: {} }

  const [voteRes, commentRes] = await Promise.all([
    sb.from('place_votes').select('place_id, user_id, value').eq('trip_id', tripId),
    sb.from('place_comments').select('place_id').eq('trip_id', tripId),
  ])
  if (voteRes.error || commentRes.error) return { available: false, votes: {}, commentCounts: {} }

  const votes: Record<string, VoteSummary> = {}
  for (const v of (voteRes.data ?? []) as Array<{ place_id: string; user_id: string; value: number }>) {
    const s = (votes[v.place_id] ??= { up: 0, down: 0, mine: 0 })
    if (v.value > 0) s.up++; else s.down++
    if (v.user_id === user.id) s.mine = v.value > 0 ? 1 : -1
  }

  const commentCounts: Record<string, number> = {}
  for (const c of (commentRes.data ?? []) as Array<{ place_id: string }>) {
    commentCounts[c.place_id] = (commentCounts[c.place_id] ?? 0) + 1
  }

  return { available: true, votes, commentCounts }
}

/** value: 1 = 👍, -1 = 👎, 0 = quitar mi voto. */
export async function setPlaceVote(placeId: string, tripId: string, value: -1 | 0 | 1): Promise<boolean> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  if (value === 0) {
    const { error } = await sb.from('place_votes').delete().eq('place_id', placeId).eq('user_id', user.id)
    return !error
  }
  const { error } = await sb.from('place_votes').upsert(
    { place_id: placeId, trip_id: tripId, user_id: user.id, value },
    { onConflict: 'place_id,user_id' },
  )
  return !error
}

export type PlaceComment = {
  id: string
  content: string
  created_at: string
  author_id: string
  author_name: string | null
  author_avatar: string | null
  mine: boolean
}

export async function getPlaceComments(placeId: string, tripId: string): Promise<{ available: boolean; comments: PlaceComment[] }> {
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { available: false, comments: [] }

  const { data, error } = await sb
    .from('place_comments')
    .select('id, content, created_at, author_id, users(name, avatar_url)')
    .eq('place_id', placeId)
    .eq('trip_id', tripId)
    .order('created_at', { ascending: true })
  if (error) return { available: false, comments: [] }

  return {
    available: true,
    comments: ((data ?? []) as any[]).map(row => ({
      id:            row.id,
      content:       row.content,
      created_at:    row.created_at,
      author_id:     row.author_id,
      author_name:   row.users?.name ?? null,
      author_avatar: row.users?.avatar_url ?? null,
      mine:          row.author_id === user.id,
    })),
  }
}

export async function addPlaceComment(placeId: string, tripId: string, content: string): Promise<PlaceComment | null> {
  const trimmed = content.trim().slice(0, 500)
  if (!trimmed) return null
  const supabase = await createClient()
  const sb = supabase as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await sb
    .from('place_comments')
    .insert({ place_id: placeId, trip_id: tripId, author_id: user.id, content: trimmed })
    .select('id, content, created_at, author_id')
    .single()
  if (error) return null

  const { data: me } = await sb.from('users').select('name, avatar_url').eq('id', user.id).maybeSingle()
  return {
    id:            data.id,
    content:       data.content,
    created_at:    data.created_at,
    author_id:     data.author_id,
    author_name:   me?.name ?? null,
    author_avatar: me?.avatar_url ?? null,
    mine:          true,
  }
}

export async function deletePlaceComment(commentId: string, tripId: string): Promise<boolean> {
  const supabase = await createClient()
  const { error } = await (supabase as any)
    .from('place_comments')
    .delete()
    .eq('id', commentId)
    .eq('trip_id', tripId)
  return !error
}
