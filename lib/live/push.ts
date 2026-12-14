// Avisos push del modo guía: monta los mensajes de Expo y lee sus respuestas.
// Puro: sin red ni Supabase, para poder probarlo.

export type PushKind = 'visited' | 'plan'

export type ExpoMessage = {
  to: string
  title: string
  body: string
  data: { tripId: string; stopId?: string }
  channelId: 'grupo'
  sound: 'default'
  priority: 'high'
}

const TOKEN = /^Expo(nent)?PushToken\[.+\]$/

// Solo se aceptan los dos formatos de token de Expo; lo demás se tira.
function validTokens(tokens: string[]): string[] {
  const seen = new Set<string>()
  for (const t of tokens) {
    if (typeof t === 'string' && (t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken[')) && TOKEN.test(t)) seen.add(t)
  }
  return Array.from(seen)
}

const clean = (s: string | null | undefined) => (s ?? '').trim()

export function buildPushMessages(input: {
  kind: PushKind
  tripId: string
  tripTitle: string | null
  actorName: string | null
  stopId?: string | null
  stopTitle?: string | null
  nextTitle?: string | null
  tokens: string[]
}): ExpoMessage[] {
  const title = clean(input.tripTitle) || 'Tabi'
  const actor = clean(input.actorName) || 'El guía'
  let body: string
  if (input.kind === 'visited') {
    const stop = clean(input.stopTitle)
    const next = clean(input.nextTitle)
    body = `${actor} marcó ${stop || 'una parada'}.${next ? ` Siguiente: ${next}.` : ''}`
  } else {
    body = `${actor} cambió el plan de hoy.`
  }
  const stopId = input.kind === 'visited' && input.stopId ? input.stopId : undefined
  const data = stopId ? { tripId: input.tripId, stopId } : { tripId: input.tripId }
  return validTokens(input.tokens).map(to => ({ to, title, body, data, channelId: 'grupo', sound: 'default', priority: 'high' }))
}

export function chunk<T>(items: T[], size: number): T[][] {
  const n = Math.max(1, Math.floor(size))
  const out: T[][] = []
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n))
  return out
}

// Los tickets de Expo llegan en el mismo orden que los mensajes enviados.
// Un ticket con details.error === 'DeviceNotRegistered' marca un token muerto
// (app desinstalada): hay que borrarlo para no seguir enviándole.
export function deadTokens(tokens: string[], tickets: unknown): string[] {
  if (!Array.isArray(tickets)) return []
  const dead: string[] = []
  tickets.forEach((t, i) => {
    const err = (t as { details?: { error?: unknown } } | null)?.details?.error
    if (err === 'DeviceNotRegistered' && tokens[i]) dead.push(tokens[i])
  })
  return dead
}
