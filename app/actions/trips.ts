'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { generateDays } from '@/lib/trips/utils'

interface CreateTripPayload {
  title: string
  destinations: string[]
  startDate: string | null
  endDate: string | null
  coverUrl: string | null
  coverAttribution: string | null
}

export async function updateTripNotes(tripId: string, notes: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const { error } = await supabase
    .from('trips')
    .update({ notes: notes || null })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error
}

export async function updateTripBudget(tripId: string, budget: number | null, currency: string): Promise<void> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  const { error } = await supabase
    .from('trips')
    .update({ budget, currency })
    .eq('id', tripId)
    .eq('owner_id', user.id)
  if (error) throw error
  revalidatePath(`/trips/${tripId}`)
}

export async function createTripAction(payload: CreateTripPayload): Promise<{ id: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: trip, error } = await supabase
    .from('trips')
    .insert({
      owner_id:          user.id,
      title:             payload.title,
      start_date:        payload.startDate,
      end_date:          payload.endDate,
      cover_url:         payload.coverUrl,
      cover_attribution: payload.coverAttribution,
    })
    .select('id')
    .single()

  if (error) throw error

  const days = generateDays(trip.id, payload.startDate, payload.endDate)
  if (days.length > 0) {
    await supabase.from('trip_days').insert(days)
  }

  if (payload.destinations.length > 0) {
    await supabase.from('trip_destinations').insert(
      payload.destinations.map((city, i) => ({ trip_id: trip.id, city, country: '', sort_order: i }))
    )
  }

  revalidatePath('/trips')
  return { id: trip.id }
}
