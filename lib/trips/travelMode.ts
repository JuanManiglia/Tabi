// Modo de trayecto — tipo + ids, SIN iconos (lucide) ni servidor, para que el
// motor puro funcione también en la app nativa. routes.ts lo reexporta.

// TRANSIT = bus; TRANSIT_RAIL = metro/tren; SHINKANSEN = tren bala (los tres
// van a Google como 'transit' pero con distinto filtro transit_mode — el
// mismo que TRANSIT_RAIL, Google no separa alta velocidad aparte). Ver
// app/actions/routes.ts.
export type TravelMode = 'WALKING' | 'BICYCLING' | 'TRANSIT' | 'TRANSIT_RAIL' | 'DRIVING' | 'SHINKANSEN'

/** Tarifa de un trayecto en transporte público (la devuelve Directions). */
export type Fare = { value: number; currency: string; text: string }

export const TRAVEL_MODE_IDS: readonly TravelMode[] = ['WALKING', 'BICYCLING', 'TRANSIT', 'TRANSIT_RAIL', 'SHINKANSEN', 'DRIVING']
