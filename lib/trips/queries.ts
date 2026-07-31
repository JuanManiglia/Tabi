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
}

export async function getTrips(): Promise<TripWithStatus[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('trips')
    .select(`
      *,
      destinations:trip_destinations(city, country, lat, lng)
    `)
    .eq('owner_id', user.id)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data ?? []).map(trip => ({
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
