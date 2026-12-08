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
  stadium: 'event', night_club: 'event', movie_theater: 'event',
}

export function categoryFromGoogleTypes(types: string[]): PlaceCategory {
  for (const t of types) {
    if (t in TYPE_MAP) return TYPE_MAP[t]
  }
  return 'custom'
}
