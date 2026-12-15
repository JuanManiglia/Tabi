import { describe, expect, it } from 'vitest'
import type { DayWeather, HourWeather } from '../hourly'
import { proposeReplan, type ReplanStop } from '../replan'

const DATE = '2026-12-10'

// Lluvia en las horas indicadas (probabilidad 80); el resto, seco
function day(rainyHours: number[]): DayWeather {
  const hours: HourWeather[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    temp: 10,
    rainProb: rainyHours.includes(hour) ? 80 : 0,
    code: null,
  }))
  return { date: DATE, tempMax: 12, tempMin: 6, code: 3, rainProbMax: 80, hours, fetchedAt: '2026-12-08T10:00:00.000Z' }
}

function stop(id: string, time: string, setting: ReplanStop['setting'], sortOrder: number, visited = false): ReplanStop {
  return { id, title: `Parada ${id}`, time, visited, setting, sortOrder }
}

// Llueve de 15:00 a 17:59
const RAINY = day([15, 16, 17])

describe('proposeReplan', () => {
  it('sin lluvia devuelve null', () => {
    const stops = [stop('a', '15:30', 'exterior', 0), stop('b', '11:00', 'interior', 1)]
    expect(proposeReplan(stops, day([]))).toBeNull()
  })

  it('cruza hora y orden de una exterior mojada con una interior seca', () => {
    const stops = [stop('a', '10:00', 'interior', 0), stop('b', '16:00', 'exterior', 1)]
    const r = proposeReplan(stops, RAINY)!
    expect(r.swaps).toEqual([{ wetId: 'b', dryId: 'a' }])
    expect(r.changes).toEqual([
      { id: 'b', title: 'Parada b', fromTime: '16:00', toTime: '10:00', sortOrder: 0 },
      { id: 'a', title: 'Parada a', fromTime: '10:00', toTime: '16:00', sortOrder: 1 },
    ])
    expect(r.stillWet).toEqual([])
  })

  it('con dos mojadas y un solo refugio, una se queda en stillWet', () => {
    const stops = [
      stop('a', '10:00', 'interior', 0),
      stop('b', '15:00', 'exterior', 1),
      stop('c', '16:00', 'exterior', 2),
    ]
    const r = proposeReplan(stops, RAINY)!
    expect(r.swaps).toEqual([{ wetId: 'b', dryId: 'a' }])
    expect(r.stillWet).toEqual(['c'])
  })

  it('ignora las paradas visitadas y las que no tienen hora', () => {
    const stops = [
      stop('a', '10:00', 'interior', 0, true), // refugio ya visitado
      stop('b', '--:--', 'interior', 1), // refugio sin hora
      stop('c', '16:00', 'exterior', 2),
      stop('d', '16:30', 'exterior', 3, true), // mojada ya visitada
      stop('e', '--:--', 'exterior', 4), // mojada sin hora
    ]
    expect(proposeReplan(stops, RAINY)).toBeNull()
    const r = proposeReplan([...stops, stop('f', '12:00', 'interior', 5)], RAINY)!
    expect(r.swaps).toEqual([{ wetId: 'c', dryId: 'f' }])
    expect(r.stillWet).toEqual([])
  })

  it('prioriza exterior sobre null cuando solo hay un refugio', () => {
    const stops = [
      stop('a', '10:00', 'interior', 0),
      stop('b', '15:00', null, 1),
      stop('c', '16:00', 'exterior', 2),
    ]
    const r = proposeReplan(stops, RAINY)!
    expect(r.swaps).toEqual([{ wetId: 'c', dryId: 'a' }])
    expect(r.stillWet).toEqual(['b'])
  })

  it('cae a mixto si no hay interior', () => {
    const stops = [
      stop('a', '11:00', 'exterior', 0), // seca, pero exterior: nunca es refugio
      stop('b', '12:00', null, 1), // seca, sin dato: nunca es refugio
      stop('c', '13:00', 'mixto', 2),
      stop('d', '16:00', 'exterior', 3),
    ]
    const r = proposeReplan(stops, RAINY)!
    expect(r.swaps).toEqual([{ wetId: 'd', dryId: 'c' }])
  })

  it('prefiere interior a mixto aunque el mixto esté más cerca', () => {
    const stops = [
      stop('a', '09:00', 'interior', 0),
      stop('b', '14:00', 'mixto', 1),
      stop('c', '16:00', 'exterior', 2),
    ]
    expect(proposeReplan(stops, RAINY)!.swaps).toEqual([{ wetId: 'c', dryId: 'a' }])
  })

  it('una interior mojada no se mueve', () => {
    const stops = [stop('a', '10:00', 'interior', 0), stop('b', '16:00', 'interior', 1)]
    expect(proposeReplan(stops, RAINY)).toBeNull()
  })

  it('elige el refugio más cercano en hora', () => {
    const stops = [
      stop('a', '09:00', 'interior', 0),
      stop('b', '13:30', 'interior', 1),
      stop('c', '19:00', 'interior', 2),
      stop('d', '15:30', 'exterior', 3),
    ]
    expect(proposeReplan(stops, RAINY)!.swaps).toEqual([{ wetId: 'd', dryId: 'b' }])
  })

  it('en empate de distancia gana la de menor sortOrder', () => {
    const stops = [
      stop('a', '19:00', 'interior', 5), // a 3 h de las 16:00
      stop('b', '13:00', 'interior', 2), // también a 3 h, pero con menor sortOrder
      stop('c', '16:00', 'exterior', 9),
    ]
    expect(proposeReplan(stops, RAINY)!.swaps).toEqual([{ wetId: 'c', dryId: 'b' }])
  })

  it('no muta la entrada', () => {
    const stops = [stop('a', '10:00', 'interior', 0), stop('b', '16:00', 'exterior', 1)]
    const copia = JSON.parse(JSON.stringify(stops))
    proposeReplan(stops, RAINY)
    expect(stops).toEqual(copia)
  })

  it('una parada fija no se mueve ni cede su hueco, y se avisa si queda bajo la lluvia', () => {
    const stops: ReplanStop[] = [
      { ...stop('a', '10:00', 'interior', 0), fixed: true },
      stop('b', '11:00', 'interior', 1),
      { ...stop('c', '15:30', 'exterior', 2), fixed: true },
      stop('d', '16:30', 'exterior', 3),
    ]
    const r = proposeReplan(stops, RAINY)!
    expect(r.swaps).toEqual([{ wetId: 'd', dryId: 'b' }])
    expect(r.changes.map(c => c.id).sort()).toEqual(['b', 'd'])
    expect(r.fixedWet).toEqual(['c'])
  })

  it('si lo único mojado es fijo, no hay propuesta', () => {
    const stops: ReplanStop[] = [stop('a', '10:00', 'interior', 0), { ...stop('b', '16:00', 'exterior', 1), fixed: true }]
    expect(proposeReplan(stops, RAINY)).toBeNull()
  })

  it('no cruza dos paradas si alguna estaría cerrada a la hora de la otra', () => {
    // El museo cierra a las 15:00: no puede ir a las 16:00, que es donde llueve.
    const museum = { ...stop('museo', '10:00', 'interior', 0), fitsAt: (time: string) => time < '15:00' }
    const garden = stop('jardin', '16:00', 'exterior', 1)
    expect(proposeReplan([museum, garden], RAINY)).toBeNull()
    // Con otro refugio abierto a esa hora, se usa ese.
    const cafe = stop('cafe', '11:00', 'interior', 2)
    expect(proposeReplan([museum, garden, cafe], RAINY)?.swaps).toEqual([{ wetId: 'jardin', dryId: 'cafe' }])
  })


  describe('traslados', () => {
    // Shibuya y Ueno están a unos 7 km en línea recta.
    const SHIBUYA = { lat: 35.658, lng: 139.7016 }
    const UENO = { lat: 35.7141, lng: 139.7774 }
    const at = (base: ReplanStop, p: { lat: number; lng: number }, dLat = 0): ReplanStop => ({ ...base, lat: p.lat + dLat, lng: p.lng })

    it('no cruza si obliga a ir y volver de un barrio a otro', () => {
      // Mañana en Shibuya (museo, café) y tarde en Ueno (parque bajo la lluvia, tienda).
      const stops = [
        at(stop('museo', '10:00', 'interior', 0), SHIBUYA),
        at(stop('cafe', '12:00', 'exterior', 1), SHIBUYA, 0.002),
        at(stop('parque', '15:00', 'exterior', 2), UENO),
        at(stop('tienda', '18:00', 'exterior', 3), UENO, 0.002),
      ]
      expect(proposeReplan(stops, RAINY)).toBeNull()
    })

    it('entre dos refugios elige el que menos traslado añade, aunque esté más lejos en hora', () => {
      // Museo del norte a primera hora, luego todo en Shibuya y la cena otra vez al
      // norte. Llevar el parque a primera hora y el museo del norte a la tarde ahorra
      // un viaje; cruzarlo con la galería de al lado no ahorra nada.
      const NORTH = 0.011 // ~1,2 km
      const stops = [
        at(stop('museo-norte', '09:00', 'interior', 0), SHIBUYA, NORTH),
        at(stop('templo', '10:00', 'exterior', 1), SHIBUYA),
        at(stop('galeria', '13:00', 'interior', 2), SHIBUYA),
        at(stop('parque', '15:00', 'exterior', 3), SHIBUYA),
        at(stop('cena-norte', '18:30', 'exterior', 4), SHIBUYA, NORTH),
      ]
      const plan = proposeReplan(stops, RAINY)
      expect(plan?.swaps).toEqual([{ wetId: 'parque', dryId: 'museo-norte' }])
      expect(plan!.extraKm).toBeLessThan(-1)
    })

    it('si el único refugio queda lejos, lo dice en farWet cuando hay otro cruce posible', () => {
      const stops = [
        at(stop('museo-ueno', '10:00', 'interior', 0), UENO, 0.002),
        at(stop('parque-ueno', '15:00', 'exterior', 1), UENO),
        at(stop('jardin-shibuya', '16:00', 'exterior', 2), SHIBUYA),
        at(stop('cena-shibuya', '19:00', 'exterior', 3), SHIBUYA, 0.002),
      ]
      const plan = proposeReplan(stops, RAINY)
      expect(plan?.swaps).toEqual([{ wetId: 'parque-ueno', dryId: 'museo-ueno' }])
      expect(plan!.farWet.length + plan!.stillWet.length).toBe(1)
    })
  })


  describe('puntos de paso (estación, hotel)', () => {
    const station = (id: string, time: string, sortOrder: number): ReplanStop => ({ ...stop(id, time, null, sortOrder), anchor: true })

    it('una estación no cuenta como mojada ni se mueve', () => {
      expect(proposeReplan([stop('museo', '10:00', 'interior', 0), station('estacion', '15:00', 1)], RAINY)).toBeNull()
    })

    it('no cruza lo de antes de la estación con lo de después', () => {
      const stops = [stop('museo', '10:00', 'interior', 0), station('estacion', '13:00', 1), stop('parque', '15:00', 'exterior', 2)]
      expect(proposeReplan(stops, RAINY)).toBeNull()
    })

    it('dentro del mismo tramo sí cruza, y la estación se queda en su sitio', () => {
      const stops = [
        stop('templo', '09:00', 'exterior', 0), station('estacion', '11:00', 1),
        stop('museo', '12:00', 'interior', 2), stop('parque', '15:00', 'exterior', 3),
      ]
      const plan = proposeReplan(stops, RAINY)
      expect(plan?.swaps).toEqual([{ wetId: 'parque', dryId: 'museo' }])
      expect(plan?.changes.some(c => c.id === 'estacion')).toBe(false)
    })
  })

})
