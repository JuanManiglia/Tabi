// Dónde estaba el usuario en cada viaje: día elegido, posición de la lista de
// Hoy, parada enfocada en el mapa y filtro de Entradas. Vive en memoria para que
// volver de una ficha o cambiar de pestaña no devuelva al principio.
export type TripUi = { dayId: string | null; hoyY: number; mapStopId: string | null; docsCat: string | null }

const EMPTY: TripUi = { dayId: null, hoyY: 0, mapStopId: null, docsCat: null }
const store = new Map<string, TripUi>()

export function getUi(tripId: string): TripUi {
  return store.get(tripId) ?? EMPTY
}

export function clearUi(): void {
  store.clear()
}

export function setUi(tripId: string, patch: Partial<TripUi>): void {
  store.set(tripId, { ...getUi(tripId), ...patch })
}
