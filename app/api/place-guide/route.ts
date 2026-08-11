import Anthropic from '@anthropic-ai/sdk'
import { enforceQuota } from '@/lib/subscriptions/server'

export const runtime = 'nodejs'

// Simple in-memory cache (per server instance) so re-opening a place is instant.
const cache = new Map<string, string>()

// Preguntas rápidas del panel "Preguntar a la IA" (estilo Wanderlog). Cada una
// tiene su propia instrucción; el frontend manda `topic`.
const TOPICS: Record<string, string> = {
  facts: `- Primero 2-3 frases de qué es y su historia o contexto.
- Luego una línea en blanco y 3-4 datos curiosos, cada uno en su propia línea empezando por "• " (arquitectura, tradiciones, qué no perderte).`,
  tips: `Responde "¿Qué debo saber antes de visitar?": 3-5 consejos prácticos, cada uno en su línea empezando por "• " (si hace falta entrada o reserva, cómo evitar colas, qué llevar, normas de vestimenta o etiqueta, mejor acceso). Concreto y accionable.`,
  time: `Responde "¿Cuánto tiempo necesito y cuál es la mejor hora?": 1-2 frases con la duración típica de la visita, y luego 2-3 líneas con "• " sobre la mejor hora del día, días a evitar y temporada ideal.`,
  nearby: `Responde "¿Qué hay cerca para combinar?": 3-4 lugares interesantes a poca distancia (para comer, ver o pasear), cada uno en su línea con "• " y una nota breve de por qué merece la pena.`,
}

export async function POST(req: Request) {
  const { name, category, address, topic, dayLabel } = await req.json().catch(() => ({}))
  if (!name || typeof name !== 'string') return new Response('', { status: 400 })
  const t = typeof topic === 'string' && TOPICS[topic] ? topic : 'facts'
  const day = typeof dayLabel === 'string' && dayLabel.trim() ? dayLabel.trim() : null

  // Ronda Q (Q8) — el día entra en la clave de caché: la misma pregunta
  // sobre el mismo lugar puede responderse distinto según el día ("mejor
  // hora" cambia con el día de la semana), así que no reusar la respuesta
  // de un día distinto.
  const key = `${name.toLowerCase()}|${address ?? ''}|${t}|${day ?? ''}`
  const cached = cache.get(key)
  if (cached) {
    return new Response(cached, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Cache': 'HIT' } })
  }

  // Per-user quota: blocks unauthenticated callers and over-limit users from
  // running uncapped Anthropic spend. Cache hits above are free.
  if (!(await enforceQuota('ai'))) {
    return new Response('AI no disponible en tu plan o límite alcanzado.', { status: 429 })
  }

  const where = address ? ` (${address})` : ''
  const cat = category ? ` [categoría: ${category}]` : ''
  const dayContext = day ? ` El usuario tiene planeado visitarlo el ${day}; ten esto en cuenta si es relevante (día de la semana, temporada).` : ''
  const prompt = `Eres un guía de viajes experto y riguroso. En español, tono cercano de guía, conciso.
Sobre "${name}"${where}${cat}:
${TOPICS[t]}${dayContext}
Si NO conoces el lugar con certeza, responde solo: "No tengo datos fiables de este lugar." y nada más. No inventes.`

  const client = new Anthropic()
  const anthropicStream = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 450,
    messages: [{ role: 'user', content: prompt }],
    stream: true,
  })

  const encoder = new TextEncoder()
  let acc = ''
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of anthropicStream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            acc += event.delta.text
            controller.enqueue(encoder.encode(event.delta.text))
          }
        }
        if (acc.trim()) cache.set(key, acc)
      } catch {
        /* end the stream gracefully */
      } finally {
        controller.close()
      }
    },
  })

  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Cache': 'MISS' } })
}
