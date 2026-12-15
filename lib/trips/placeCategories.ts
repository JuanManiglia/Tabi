import { type PlaceCategory } from './placeTypes'

// Map Google Places types → our category
const TYPE_MAP: Record<string, PlaceCategory> = {
  restaurant: 'food', cafe: 'food', bar: 'food', bakery: 'food',
  food: 'food', meal_takeaway: 'food', meal_delivery: 'food',
  lodging: 'hotel', hotel: 'hotel',
  airport: 'transport', train_station: 'transport', transit_station: 'transport',
  bus_station: 'transport', subway_station: 'transport',
  store: 'shopping', shopping_mall: 'shopping', clothing_store: 'shopping',
  park: 'nature', natural_feature: 'nature', campground: 'nature',
  museum: 'attraction', art_gallery: 'attraction', tourist_attraction: 'attraction',
  church: 'attraction', mosque: 'attraction', temple: 'attraction',
  amusement_park: 'attraction', zoo: 'attraction', aquarium: 'attraction',
  stadium: 'event', movie_theater: 'event',
  // Tipos de la API nueva de Places que la lista de arriba no cubría.
  buddhist_temple: 'attraction', shinto_shrine: 'attraction', hindu_temple: 'attraction', synagogue: 'attraction',
  castle: 'attraction', historical_landmark: 'attraction', cultural_landmark: 'attraction', monument: 'attraction',
  observation_deck: 'attraction',
  garden: 'nature', botanical_garden: 'nature', national_park: 'nature', beach: 'nature', hiking_area: 'nature',
  night_club: 'nightlife', karaoke: 'nightlife', pub: 'nightlife', wine_bar: 'nightlife', casino: 'nightlife',
  gym: 'sport', fitness_center: 'sport', sports_complex: 'sport', sports_club: 'sport', swimming_pool: 'sport',
  ski_resort: 'sport', golf_course: 'sport', ice_skating_rink: 'sport',
  spa: 'wellness', sauna: 'wellness', public_bath: 'wellness', massage: 'wellness', wellness_center: 'wellness',
  yoga_studio: 'wellness',
}

export function categoryFromGoogleTypes(types: string[]): PlaceCategory {
  for (const t of types) {
    if (t in TYPE_MAP) return TYPE_MAP[t]
  }
  return 'custom'
}
