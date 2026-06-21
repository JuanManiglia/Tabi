import Anthropic from '@anthropic-ai/sdk'
import { enforceQuota } from '@/lib/subscriptions/server'

export const runtime = 'nodejs'

// Simple in-memory cache (per server instance) so re-opening a place is instant.
const cache = new Map<string, string>()

export async function POST(req: Request) {
  const { name, category, address } = await req.json().catch(() => ({}))
  if (!name || typeof name !== 'string') return new Response('', { status: 400 })

  const key = `${name.toLowerCase()}|${address ?? ''}`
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
  const prompt = `Eres un guía de viajes experto y riguroso. En español, tono cercano de guía, conciso.
Sobre "${name}"${where}${cat}:
- Primero 2-3 frases de qué es y su historia o contexto.
- Luego una línea en blanco y 3-4 datos curiosos, cada uno en su propia línea empezando por "• " (arquitectura, tradiciones, qué no perderte, cómo visitarlo).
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
