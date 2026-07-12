// Matemática pura del ledger de gastos (sin dependencias de UI ni de red):
// netos por persona y simplificación de deudas. Vive separada del componente
// para poder testearla de forma aislada.

export type LedgerLikeExpense    = { amount: number; paid_by: string; participant_ids: string[] }
export type LedgerLikeSettlement = { amount: number; from_user: string; to_user: string }
export type Transfer             = { from: string; to: string; amount: number }

/** Neto por persona: + = le deben, − = debe. La suma total siempre es ~0. */
export function computeNets(
  expenses: LedgerLikeExpense[],
  settlements: LedgerLikeSettlement[],
): Map<string, number> {
  const net = new Map<string, number>()
  const bump = (id: string, delta: number) => net.set(id, (net.get(id) ?? 0) + delta)
  for (const e of expenses) {
    const n = e.participant_ids.length
    if (n === 0) continue
    bump(e.paid_by, e.amount)
    for (const p of e.participant_ids) bump(p, -e.amount / n)
  }
  for (const s of settlements) {
    // from paga su deuda → su neto sube; to la cobra → su neto baja
    bump(s.from_user, s.amount)
    bump(s.to_user, -s.amount)
  }
  return net
}

/** Greedy: empareja al mayor deudor con el mayor acreedor hasta saldar todo. */
export function simplifyDebts(net: Map<string, number>): Transfer[] {
  const debtors   = Array.from(net.entries()).filter(([, v]) => v < -0.005).sort((a, b) => a[1] - b[1])
  const creditors = Array.from(net.entries()).filter(([, v]) => v >  0.005).sort((a, b) => b[1] - a[1])
  const d = debtors.map(([id, v]) => ({ id, v }))
  const c = creditors.map(([id, v]) => ({ id, v }))
  const out: Transfer[] = []
  let i = 0, j = 0
  while (i < d.length && j < c.length) {
    const x = Math.min(-d[i].v, c[j].v)
    out.push({ from: d[i].id, to: c[j].id, amount: Math.round(x * 100) / 100 })
    d[i].v += x; c[j].v -= x
    if (d[i].v > -0.005) i++
    if (c[j].v <  0.005) j++
  }
  return out
}
