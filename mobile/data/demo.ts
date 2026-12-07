// TEMPORAL: todo lo falso vive aquí (servidor en memoria de la demo sin login).
import { applyOutbox } from '@/lib/sync'
import type { Snapshot } from '@/lib/sync'
import { loadTripState } from './db'
import { DEMO_TRIP_ID, configureDemo, flush, setDemoOnline } from './tripStore'

export { DEMO_TRIP_ID }

const p = (
  id: string, sort_order: number, title: string, title_ja: string | null, start_time: string,
  walk_min: number | null, tag: string | null, kind: 'place' | 'food', visited_at: string | null,
) => ({ id, trip_day_id: 'd6', sort_order, title, title_ja, start_time, walk_min, tag, kind, visited_at, visited_by: null })

function seedSnapshot(): Snapshot {
  return {
    trip_days: [{ id: 'd6', day_number: 6, total_days: 14, date: '2026-11-12', city: 'Kioto', city_ja: '京都' }],
    places: [
      p('p1', 1, 'Fushimi Inari Taisha', '伏見稲荷大社', '09:10', null, null, 'place', '2026-11-12T09:40:00.000Z'),
      p('p2', 2, 'Kiyomizu-dera', '清水寺', '11:30', 12, null, 'place', null),
      p('p3', 3, 'Sannenzaka', '三年坂', '13:00', 8, null, 'place', null),
      p('p4', 4, 'Comer · udon', null, '13:45', 3, null, 'food', null),
      p('p5', 5, 'Mercado de Nishiki', '錦市場', '15:00', 18, 'CUBIERTO', 'place', null),
      p('p6', 6, 'Yasaka-jinja', '八坂神社', '17:15', 14, 'LLUVIA', 'place', null),
    ],
  }
}

// Interruptor de red propio de la demo (no depende de la red real).
let demoNet = true

export function setDemoNet(value: boolean) {
  demoNet = value
  setDemoOnline(value)
  if (value) void flush(DEMO_TRIP_ID)
}

let installed = false

export function installDemo() {
  if (installed) return
  installed = true

  // "Servidor" falso en memoria, inicializado desde lo guardado para que tras reiniciar coincida
  let server: Snapshot = loadTripState(DEMO_TRIP_ID)?.snapshot ?? seedSnapshot()

  configureDemo({
    seed: () => seedSnapshot(),
    send: async op => {
      if (!demoNet) return { ok: false, retry: true, reason: 'sin red' }
      await new Promise(r => setTimeout(r, 400))
      // Pudo cortarse la red durante la espera
      if (!demoNet) return { ok: false, retry: true, reason: 'sin red' }
      server = applyOutbox(server, [op]).view
      return { ok: true }
    },
    // Simula el refetch tras enviar
    pull: async () => ({ places: [...server.places], trip_days: [...server.trip_days] }),
  })

  void flush(DEMO_TRIP_ID)
}
