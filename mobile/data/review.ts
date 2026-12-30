import type { Draft } from '@/lib/create/draft'
import type { Proposal, ReviewInput } from '@/lib/create/review'
import type { Pace } from '@/lib/create/types'
import { supabase } from './supabase'

// Repaso del borrador con IA. La app manda solo ids y números; el servidor pone
// los datos de cada lugar, llama al modelo y devuelve propuestas ya validadas.

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://tabi-app-six.vercel.app'

export type ReviewResult =
  | { ok: true; summary: string; proposals: Proposal[] }
  | { ok: false; reason: 'session' | 'limit' | 'offline' | 'error' }

function toInput(draft: Draft, pace: Pace): ReviewInput {
  const plan: ReviewInput['plan'] = []
  const seen: Record<string, number> = {}
  for (const day of draft.days) {
    seen[day.city] = (seen[day.city] ?? 0) + 1
    plan.push({ city: day.city, cityDay: seen[day.city], stops: day.stops.map(s => s.place.id) })
  }
  return {
    pace,
    cities: draft.cityDays.map(c => ({ city: c.city, days: c.days, excursion: c.excursion })),
    plan,
    left: draft.cityDays.flatMap(c => c.left.map(p => p.id)).slice(0, 60),
  }
}

export async function reviewDraft(draft: Draft, pace: Pace): Promise<ReviewResult> {
  if (!supabase) return { ok: false, reason: 'session' }
  let token: string | undefined
  try { token = (await supabase.auth.getSession()).data.session?.access_token } catch { /* sin sesión */ }
  if (!token) return { ok: false, reason: 'session' }
  try {
    const res = await fetch(`${API_BASE}/api/draft-review`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(toInput(draft, pace)),
    })
    if (res.status === 401) return { ok: false, reason: 'session' }
    if (res.status === 429) return { ok: false, reason: 'limit' }
    if (!res.ok) return { ok: false, reason: 'error' }
    const body = (await res.json()) as { summary?: unknown; proposals?: unknown }
    return {
      ok: true,
      summary: typeof body.summary === 'string' ? body.summary : '',
      proposals: Array.isArray(body.proposals) ? (body.proposals as Proposal[]) : [],
    }
  } catch {
    return { ok: false, reason: 'offline' }
  }
}
