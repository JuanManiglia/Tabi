'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { generateDays } from './utils'

export async function createTrip(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const title = formData.get('title') as string
  const startDate = formData.get('start_date') as string || null
  const endDate = formData.get('end_date') as string || null
  const currency = formData.get('currency') as string || 'EUR'
  const budget = formData.get('budget') ? Number(formData.get('budget')) : null

  const { data: trip, error } = await supabase
    .from('trips')
    .insert({ owner_id: user.id, title, start_date: startDate, end_date: endDate, currency, budget })
    .select()
    .single()

  if (error) throw error

  // Auto-generar días si hay fechas
  const days = generateDays(trip.id, startDate, endDate)
  if (days.length > 0) {
    const { error: daysError } = await supabase.from('trip_days').insert(days)
    if (daysError) throw daysError
  }

  // Añadir destinos si se proporcionaron
  const destinations = formData.getAll('destinations') as string[]
  if (destinations.length > 0) {
    const destInserts = destinations
      .filter(Boolean)
      .map((city, i) => ({ trip_id: trip.id, city, country: '', sort_order: i }))
    await supabase.from('trip_destinations').insert(destInserts)
  }

  revalidatePath('/trips')
  redirect(`/trips/${trip.id}`)
}

export async function updateTrip(id: string, formData: FormData) {
  const supabase = await createClient()

  const title = formData.get('title') as string
  const startDate = formData.get('start_date') as string || null
  const endDate = formData.get('end_date') as string || null
  const currency = formData.get('currency') as string
  const budget = formData.get('budget') ? Number(formData.get('budget')) : null

  const { error } = await supabase
    .from('trips')
    .update({ title, start_date: startDate, end_date: endDate, currency, budget })
    .eq('id', id)

  if (error) throw error

  // Regenerate days to match new date range
  await supabase.from('trip_days').delete().eq('trip_id', id)
  const days = generateDays(id, startDate, endDate)
  if (days.length > 0) {
    const { error: daysError } = await supabase.from('trip_days').insert(days)
    if (daysError) throw daysError
  }

  revalidatePath(`/trips/${id}`)
  revalidatePath('/trips')
  redirect(`/trips/${id}/settings`)
}

export async function deleteTrip(id: string) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('trips')
    .delete()
    .eq('id', id)

  if (error) throw error

  revalidatePath('/trips')
  redirect('/trips')
}

export async function toggleTripPublic(id: string, isPublic: boolean) {
  const supabase = await createClient()

  const { error } = await supabase
    .from('trips')
    .update({ is_public: isPublic })
    .eq('id', id)

  if (error) throw error

  revalidatePath(`/trips/${id}/settings`)
  revalidatePath(`/share`)
}
