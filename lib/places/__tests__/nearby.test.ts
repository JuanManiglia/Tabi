import { describe, expect, it } from 'vitest'
import {
  boxTooBig, buildQuery, cuisineLabel, dedupePois, detourMin, distanceToPathM, formatDistance, insertionIndex, parsePois, placeLabels,
  roundBox, simpleHours, toScreen, visiblePois,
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
    expect(pois[0]).toEqual({ id: 'node/1', name: 'Honke Owariya', nameJa: '本家尾張屋', lat: 35.011, lng: 135.768, group: 'food', label: 'RESTAURANTE', category: 'food', cuisine: null, hours: null, commonsFile: null, wikidata: null })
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

describe('detalles del punto', () => {
  it('traduce la cocina y toma el primer valor', () => {
    expect(cuisineLabel('ramen;japanese')).toBe('RAMEN')
    expect(cuisineLabel('coffee_shop')).toBe('CAFÉ')
    expect(cuisineLabel('hot_pot')).toBe('HOT POT')
    expect(cuisineLabel('constructor')).toBe('CONSTRUCTOR')
    expect(cuisineLabel('')).toBeNull()
    expect(cuisineLabel(undefined)).toBeNull()
  })
  it('solo muestra horarios sencillos', () => {
    expect(simpleHours('24/7')).toBe('24 H')
    expect(simpleHours('09:30-16:30')).toBe('9:30–16:30')
    expect(simpleHours('Mo-Su 11:00-22:00')).toBe('11:00–22:00')
    expect(simpleHours('Mo-Fr 09:00-17:00; Sa off')).toBeNull()
    expect(simpleHours('09:00-12:00,13:00-17:00')).toBeNull()
    expect(simpleHours('Tu-Su 09:00-17:00')).toBeNull()
    expect(simpleHours('99:00-17:00')).toBeNull()
    expect(simpleHours(null)).toBeNull()
  })
  const one = (tags: Record<string, string>) =>
    parsePois({ elements: [{ type: 'node', id: 1, lat: 35, lon: 135, tags: { amenity: 'cafe', name: 'X', ...tags } }] })[0]
  it('saca el archivo de Commons y el identificador de Wikidata', () => {
    expect(one({ wikimedia_commons: 'File:A b.jpg' }).commonsFile).toBe('File:A b.jpg')
    expect(one({ wikimedia_commons: 'Category:Kioto', image: 'File:C.jpg' }).commonsFile).toBe('File:C.jpg')
    expect(one({ image: 'https://commons.wikimedia.org/wiki/File:%E5%AF%BA_1.jpg?uselang=es' }).commonsFile).toBe('File:寺_1.jpg')
    expect(one({ image: 'https://commons.wikimedia.org/wiki/File:%E5.jpg' }).commonsFile).toBeNull()
    expect(one({ image: 'https://example.com/foto.jpg' }).commonsFile).toBeNull()
    expect(one({ wikidata: 'Q42' }).wikidata).toBe('Q42')
    expect(one({ wikidata: 'Q42;Q43' }).wikidata).toBeNull()
  })
  it('rellena cocina y horario', () => {
    expect(one({ cuisine: 'sushi', opening_hours: '10:00-20:00' })).toMatchObject({ cuisine: 'SUSHI', hours: '10:00–20:00' })
  })
})

describe('nombres sobre el mapa', () => {
  const screen = { width: 360, height: 640 }
  const pt = (id: string, x: number, y: number) => ({ id, x, y, name: 'Nombre' })

  it('proyecta la región a píxeles', () => {
    const region = { latitude: 35, longitude: 135, latitudeDelta: 0.02, longitudeDelta: 0.01 }
    const mid = toScreen({ lat: 35, lng: 135 }, region, screen)
    expect([mid.x, mid.y]).toEqual([180, 320])
    const corner = toScreen({ lat: 35.01, lng: 135.005 }, region, screen)
    expect(Math.round(corner.x)).toBe(360)
    expect(Math.round(corner.y)).toBe(0)
  })
  it('a la derecha por defecto y a la izquierda en el borde', () => {
    expect(placeLabels([pt('a', 100, 100), pt('b', 340, 300)], screen)).toEqual({ a: 'right', b: 'left' })
  })
  it('en un grupo de tres, el tercero se queda sin nombre', () => {
    expect(placeLabels([pt('a', 180, 100), pt('b', 180, 106), pt('c', 180, 112)], screen)).toEqual({ a: 'right', b: 'left' })
  })
  it('respeta el tope, los obstáculos y la pantalla', () => {
    const far = [pt('a', 100, 100), pt('b', 100, 200), pt('c', 100, 300)]
    expect(Object.keys(placeLabels(far, { ...screen, max: 2 }))).toEqual(['a', 'b'])
    expect(placeLabels([pt('a', 100, 100)], { ...screen, obstacles: [{ x: 120, y: 90, w: 26, h: 26 }] })).toEqual({ a: 'left' })
    expect(placeLabels([pt('a', -5, 100), pt('b', 100, 700)], screen)).toEqual({})
  })
})

describe('detourMin', () => {
  it('resta el tramo directo, sin bajar de cero', () => {
    expect(detourMin(6, 9, 10)).toBe(5)
    expect(detourMin(3, 3, 10)).toBe(0)
    expect(detourMin(7, 0, 0)).toBe(7)
  })
  it('null si falta algún tiempo', () => {
    expect(detourMin(null, 9, 10)).toBeNull()
    expect(detourMin(6, undefined, 10)).toBeNull()
    expect(detourMin(6, 9, null)).toBeNull()
  })
})
