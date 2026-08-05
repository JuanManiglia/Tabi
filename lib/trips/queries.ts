import { createClient } from '@/lib/supabase/server'
import { deriveStatus, type TripStatus } from './utils'

export type TripWithStatus = {
  id: string
  owner_id: string
  title: string
  cover_url: string | null
  cover_attribution: string | null
  start_date: string | null
  end_date: string | null
  currency: string | null
  budget: number | null
  notes: string | null
  is_public: boolean | null
  is_template: boolean | null
  template_description: string | null
  opt_in_explore: boolean | null
  opt_in_explore_at: string | null
  template_published_at: string | null
  share_token: string | null
  created_at: string | null
  /** Fin del día por defecto del viaje (min desde medianoche). Override por día en trip_days.day_end_min. */
  day_end_min: number
  /** Inicio del día por defecto del viaje (min desde medianoche). Override por día en trip_days.day_start_min. */
  day_start_min: number
  status: TripStatus
  destinations: Array<{ city: string; country: string; lat: number | null; lng: number | null }>
  /** Presente solo en viajes ajenos donde soy colaborador aceptado. */
  shared_role?: 'viewer' | 'editor' | 'admin'
}

export async function getTrips(): Promise<TripWithStatus[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  // Mis viajes = los que poseo + los compartidos conmigo (colaboración
  // aceptada). RLS ya permite leer ambos; el filtro por owner_id solo no basta
  // — un invitado aceptado veía "Mis viajes" vacío.
  const sb = supabase as any
  const [own, collabs] = await Promise.all([
    sb.from('trips')
      .select(`*, destinations:trip_destinations(city, country, lat, lng)`)
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false }),
    sb.from('trip_collaborators')
      .select('trip_id, role')
      .eq('user_id', user.id)
      .eq('status', 'accepted'),
  ])
  if (own.error) throw new Error(own.error.message)

  const roleByTrip = new Map<string, 'viewer' | 'editor' | 'admin'>()
  for (const c of collabs.data ?? []) roleByTrip.set(c.trip_id, c.role)
  const ownIds = new Set((own.data ?? []).map((t: any) => t.id))
  const sharedIds = Array.from(roleByTrip.keys()).filter(id => !ownIds.has(id))

  let shared: any[] = []
  if (sharedIds.length > 0) {
    const res = await sb
      .from('trips')
      .select(`*, destinations:trip_destinations(city, country, lat, lng)`)
      .in('id', sharedIds)
      .order('created_at', { ascending: false })
    if (!res.error) shared = res.data ?? []
  }

  return [
    ...(own.data ?? []),
    ...shared.map((t: any) => ({ ...t, shared_role: roleByTrip.get(t.id) })),
  ].map((trip: any) => ({
    ...trip,
    status: deriveStatus(trip.start_date, trip.end_date),
  }))
}

export async function getPublicTemplates(): Promise<TripWithStatus[]> {
  const supabase = await createClient()

  const { data, error } = await (supabase as any)
    .from('trips')
    .select(`*, destinations:trip_destinations(city, country, lat, lng)`)
    .eq('is_template', true)
    .eq('is_public', true)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data ?? []).map((trip: any) => ({
    ...trip,
    status: deriveStatus(trip.start_date, trip.end_date),
  }))
}

/** Plantilla pública por id — para la página de detalle indexable. */
export async function getTemplateById(id: string): Promise<TripWithStatus | null> {
  const supabase = await createClient()

  const { data, error } = await (supabase as any)
    .from('trips')
    .select(`*, destinations:trip_destinations(city, country, lat, lng)`)
    .eq('id', id)
    .eq('is_template', true)
    .eq('is_public', true)
    .maybeSingle()

  if (error || !data) return null

  return {
    ...data,
    status: deriveStatus(data.start_date, data.end_date),
  }
}

export async function getTripById(id: string): Promise<TripWithStatus | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('trips')
    .select(`
      *,
      destinations:trip_destinations(city, country, lat, lng)
    `)
    .eq('id', id)
    .single()

  if (error) return null

  return {
    ...data,
    status: deriveStatus(data.start_date, data.end_date),
  }
}
