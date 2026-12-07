import type { DeadOp, Op } from './types'

export type SendResult = { ok: true } | { ok: false; retry: boolean; reason: string }
export type Sender = (op: Op) => Promise<SendResult>

// Clasifica un error de red/HTTP: sin status, 5xx, 408 y 429 se reintentan.
export function classifyError(
  e: { status?: number; code?: string; message?: string } | null | undefined,
): { retry: boolean; reason: string } {
  const status = e?.status
  const base = e?.code ?? e?.message ?? 'desconocido'
  const reason = status != null ? `${status} ${base}` : base
  const retry = status == null || status >= 500 || status === 408 || status === 429
  return { retry, reason }
}

// Envía la cola en orden, de una en una. Nunca rechaza ni muta la entrada.
export async function drain(
  outbox: Op[],
  send: Sender,
  now: () => number,
): Promise<{ remaining: Op[]; sent: Op[]; dead: DeadOp[] }> {
  const sent: Op[] = []
  const dead: DeadOp[] = []
  const deadInserts = new Set<string>()

  for (let i = 0; i < outbox.length; i++) {
    const op = outbox[i]
    const key = `${op.table}:${op.rowId}`

    if (deadInserts.has(key)) {
      dead.push({ op, reason: 'insert rechazado', failedAt: now() })
      continue
    }

    let result: SendResult
    try {
      result = await send(op)
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      result = { ok: false, retry: true, reason: message }
    }

    if (result.ok) {
      sent.push(op)
    } else if (result.retry) {
      return { remaining: outbox.slice(i), sent, dead }
    } else {
      dead.push({ op, reason: result.reason, failedAt: now() })
      if (op.kind === 'insert') deadInserts.add(key)
    }
  }

  return { remaining: [], sent, dead }
}
