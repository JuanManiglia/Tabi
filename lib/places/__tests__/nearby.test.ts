import { describe, expect, it } from 'vitest'
import {
  boxTooBig, buildQuery, dedupePois, distanceToPathM, formatDistance, insertionIndex, parsePois, roundBox, visiblePois,
} from '../nearby'

const overpass = {
  elements: [
    { type: 'node', id: 1, lat: 35.011, lon: 135.768, tags: { amenity: 'restaurant', name: '本家尾張屋', 'name:en': 'Honke Owariya' } },
    { type: 'way', id: 2, center: { lat: 35.0037, lon: 135.7785 }, tags: { amenity: 'place_of_worship', religion: 'shinto', name: '八坂神社', 'name:es': 'Santuario Yasaka', 'name:en': 'Yasaka Shrine' } },
    { type: 'node', id: 3, lat: 35.0, lon: 135.77, tags: { shop: 'gift', name: 'Tienda' } },
    { type: 'node', id: 4, lat: 35.0, lon: 135.771, tags: { leisure: 'garden', name: 'Jardín' } },
    { type: 'node', id: 5, lat: 35.0, lon: 135.772, tags: { historic: 'castle', name: 'Castillo' } },
    { type: 'node', id: 5, lat: 35.0, lon: 135.772, tags: { historic: 'castle', name: 'Castillo' } },
    { type: 'node', id: 6, lat: 35.0, lon: 135.773, tags: { amenity: 'restaurant' } },
    { type: 'way', id: 7, tags: { amenity: 'cafe', name: 'Sin posición' } },
    { type: 'node', id: 8, lat: 35.0, lon: 135.774, tags: { amenity: 'bank', name: 'Banco' } },
    'basura',
  ],
}

describe('buildQuery', () => {
  it('lleva la caja en orden sur, oeste, norte, este y un tope por grupo', () => {
    const q = buildQuery({ south: 35, west: 135.7, north: 35.02, east: 135.72 })
    expect(q.indexOf('[out:json][timeout:15][bbox:35.00000,135.70000,35.02000,135.72000];')).toBe(0)
    expect(q.split('out center 60;')).toHaveLength(6)
    expect(q).toContain('nwr["name"]["amenity"="place_of_worship"];')
  })
})

describe('caja', () => {
  it('rechaza lados de más de 4 km', () => {
    expect(boxTooBig({ south: 35, west: 135.7, north: 35.03, east: 135.74 })).toBe(false)
    expect(boxTooBig({ south: 35, west: 135.7, north: 35.05, east: 135.72 })).toBe(true)
    expect(boxTooBig({ south: 35, west: 135.7, north: 35.01, east: 135.76 })).toBe(true)
  })
  it('redondea hacia fuera', () => {
    expect(roundBox({ south: 35.0012, west: 135.7011, north: 35.0121, east: 135.7149 })).toEqual({ south: 35, west: 135.7, north: 35.015, east: 135.715 })
  })
})

describe('parsePois', () => {
  const pois = parsePois(overpass)
  it('solo con nombre, posición y tipo, sin repetidos', () => {
    expect(pois.map(p => p.id)).toEqual(['node/1', 'way/2', 'node/3', 'node/4', 'node/5'])
  })
  it('prefiere el nombre en español, luego inglés, y guarda el japonés', () => {
    expect(pois[0]).toEqual({ id: 'node/1', name: 'Honke Owariya', nameJa: '本家尾張屋', lat: 35.011, lng: 135.768, group: 'food', label: 'RESTAURANTE', category: 'food' })
    expect(pois[1]).toMatchObject({ name: 'Santuario Yasaka', nameJa: '八坂神社', group: 'temple', label: 'SANTUARIO' })
    expect(pois[2].nameJa).toBeNull()
  })
  it('clasifica tiendas, parques y cultura', () => {
    expect(pois.slice(2).map(p => [p.group, p.category])).toEqual([['shop', 'shopping'], ['view', 'nature'], ['culture', 'attraction']])
  })
  it('tolera basura', () => {
    expect(parsePois(null)).toEqual([])
    expect(parsePois({ elements: 'x' })).toEqual([])
  })
  it('filtra por grupo y reparte el tope', () => {
    expect(visiblePois(pois, 'temple').map(p => p.id)).toEqual(['way/2'])
    expect(visiblePois(pois, null, 2).map(p => p.group)).toEqual(['food', 'temple'])
  })
})

describe('dedupePois', () => {
  const pois = parsePois(overpass)
  it('quita lo que ya está en el viaje por cercanía o por nombre', () => {
    const left = dedupePois(pois, [
      { title: 'Otra cosa', lat: 35.0111, lng: 135.768 },
      { title: 'santuario  YASAKA', lat: null, lng: null },
      { title: 'jardin', lat: null, lng: null },
    ])
    expect(left.map(p => p.id)).toEqual(['node/3', 'node/5'])
  })
  it('reconoce el nombre japonés de una parada', () => {
    expect(dedupePois(pois, [{ title: '八坂神社', lat: null, lng: null }]).map(p => p.id)).not.toContain('way/2')
  })
})

describe('ruta', () => {
  const a = { lat: 35, lng: 135.77 }
  const b = { lat: 35, lng: 135.78 }
  const c = { lat: 35.01, lng: 135.78 }

  it('mide hasta el tramo, no solo hasta las paradas', () => {
    const d = distanceToPathM({ lat: 35.001, lng: 135.775 }, [a, b])
    expect(Math.round(d ?? 0)).toBe(111)
    expect(distanceToPathM(a, [])).toBeNull()
    expect(formatDistance(183)).toBe('180 M')
    expect(formatDistance(1240)).toBe('1,2 KM')
  })

  it('inserta de camino', () => {
    expect(insertionIndex({ lat: 35.001, lng: 135.775 }, [a, b, c])).toBe(1)
    expect(insertionIndex({ lat: 35.005, lng: 135.781 }, [a, b, c])).toBe(2)
  })
  it('lo que queda más allá del final se añade al final', () => {
    expect(insertionIndex({ lat: 35.02, lng: 135.78 }, [a, b, c])).toBe(3)
  })
  it('día vacío y una sola parada', () => {
    expect(insertionIndex(a, [])).toBe(0)
    expect(insertionIndex(b, [a])).toBe(1)
  })
  it('usa el hotel de salida y de vuelta', () => {
    const hotel = { lat: 34.99, lng: 135.77 }
    expect(insertionIndex({ lat: 34.995, lng: 135.7701 }, [a, b], { start: hotel })).toBe(0)
    expect(insertionIndex({ lat: 34.995, lng: 135.775 }, [a, b], { end: hotel })).toBe(2)
  })
  it('salta las paradas sin coordenadas', () => {
    expect(insertionIndex({ lat: 35.001, lng: 135.775 }, [a, null, b])).toBe(1)
    expect(insertionIndex(a, [null, null])).toBe(2)
  })
})
