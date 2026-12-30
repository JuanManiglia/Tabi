// Ciudades del catálogo de Japón. Módulo PURO: lo comparten la web y la app Expo.
// Las coordenadas son el centro aproximado de cada ciudad (±0,05°): solo sirven
// para ordenar y como respaldo, nunca para calcular traslados.

export type CityMeta = {
  key: string
  name: string
  nameJa: string
  lat: number
  lng: number
  // Posición en la ruta lógica de un primer viaje (de Tokio hacia el oeste)
  order: number
  // Si alguna de estas bases también está en el viaje, la ciudad es una excursión
  // de día desde ella y no suma noches.
  dayTripFrom?: string[]
  // Noches mínimas recomendadas para dormir allí. Informativo: el borrador solo
  // exige un día por ciudad.
  minNights: number
  // Una frase corta (máx. 90 caracteres) sobre lo que hace especial a la ciudad;
  // se muestra en su carta al elegir ciudades.
  blurb: string
}

export const CITIES: CityMeta[] = [
  { key: 'tokio', name: 'Tokio', nameJa: '東京', lat: 35.68, lng: 139.76, order: 1, minNights: 3, blurb: 'Neones, templos entre rascacielos y la mejor comida del país' },
  { key: 'nikko', name: 'Nikko', nameJa: '日光', lat: 36.75, lng: 139.6, order: 2, dayTripFrom: ['tokio'], minNights: 1, blurb: 'Santuarios cubiertos de oro, cedros centenarios, lagos y cascadas de montaña' },
  { key: 'kamakura', name: 'Kamakura', nameJa: '鎌倉', lat: 35.32, lng: 139.55, order: 3, dayTripFrom: ['tokio'], minNights: 1, blurb: 'Antigua capital samurái con un Gran Buda, templos zen y playa a una hora de Tokio' },
  { key: 'hakone', name: 'Hakone', nameJa: '箱根', lat: 35.23, lng: 139.02, order: 4, minNights: 1, blurb: 'Aguas termales, valles volcánicos, lago con barcos y vistas al Fuji' },
  { key: 'kawaguchiko', name: 'Kawaguchiko', nameJa: '河口湖', lat: 35.5, lng: 138.77, order: 5, minNights: 1, blurb: 'Las mejores postales del monte Fuji, con lagos, pagodas y aire de montaña' },
  { key: 'takayama', name: 'Takayama', nameJa: '高山', lat: 36.14, lng: 137.25, order: 6, minNights: 1, blurb: 'Casas de madera de la época Edo, bodegas de sake y los Alpes japoneses' },
  { key: 'kanazawa', name: 'Kanazawa', nameJa: '金沢', lat: 36.56, lng: 136.66, order: 7, minNights: 1, blurb: 'Barrios de geishas y samuráis, uno de los grandes jardines del país y pan de oro' },
  { key: 'kioto', name: 'Kioto', nameJa: '京都', lat: 35.01, lng: 135.77, order: 8, minNights: 3, blurb: 'Miles de templos, santuarios y jardines, y las calles de geishas de Gion' },
  { key: 'nara', name: 'Nara', nameJa: '奈良', lat: 34.69, lng: 135.8, order: 9, dayTripFrom: ['kioto', 'osaka'], minNights: 1, blurb: 'Ciervos sueltos, un Buda gigante y algunos de los templos más antiguos de Japón' },
  { key: 'koyasan', name: 'Koyasan', nameJa: '高野山', lat: 34.21, lng: 135.58, order: 10, minNights: 1, blurb: 'Monte sagrado donde dormir en un templo y pasear entre tumbas bajo cedros' },
  { key: 'osaka', name: 'Osaka', nameJa: '大阪', lat: 34.69, lng: 135.5, order: 11, minNights: 2, blurb: 'Comida callejera, neones y la gente más abierta y ruidosa de Japón' },
  { key: 'hiroshima', name: 'Hiroshima', nameJa: '広島', lat: 34.39, lng: 132.46, order: 12, minNights: 1, blurb: 'Memorial de la Paz, una ciudad renacida y su propio okonomiyaki' },
  { key: 'miyajima', name: 'Miyajima', nameJa: '宮島', lat: 34.3, lng: 132.32, order: 13, dayTripFrom: ['hiroshima'], minNights: 1, blurb: 'Isla sagrada del torii flotante, con ciervos, montaña y ostras' },
]

// Devuelve undefined si la clave no es una ciudad conocida: el catálogo puede
// crecer antes que esta tabla y el resto del código debe tolerarlo.
export function cityOf(key: string): CityMeta | undefined {
  return CITIES.find(c => c.key === key)
}
