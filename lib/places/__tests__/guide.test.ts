import { describe, expect, it } from 'vitest'
import { GUIDE_SCHEMA, GUIDE_TTL_DAYS, GUIDE_UNKNOWN_TTL_DAYS, buildGuidePrompt, isGuideFresh, pickWikiTitle, toPlaceGuide } from '../guide'

const NOW_ISO = '2026-12-08T10:00:00.000Z'
const SOURCES = [{ title: 'Senso-ji', url: 'https://es.wikipedia.org/wiki/Senso-ji' }]

const ok = {
  status: 'ok',
  intro: ' Templo budista más antiguo de Tokio. ',
  history: 'Fundado en el año 645.',
  highlights: ['Kaminarimon', 'Nakamise', 'Pagoda', 'Jardín', 'Sala principal', 'Sexta'],
  tips: ['Ve temprano', '', 'Lleva efectivo', 3, 'a', 'b', 'c'],
  etiquette: ['Purifícate', 'Sin fotos dentro', 'Silencio', 'Cuarta'],
  duration: '1 h – 1 h 30',
  bestTime: 'Al amanecer.',
  setting: 'mixto',
}

describe('toPlaceGuide', () => {
  it('mapea la salida correcta y recorta listas y espacios', () => {
    const g = toPlaceGuide('abc', ok, SOURCES, 'claude-haiku-5-5', NOW_ISO)
    expect(g.status).toBe('ok')
    expect(g.intro).toBe('Templo budista más antiguo de Tokio.')
    expect(g.highlights).toHaveLength(5)
    expect(g.tips).toEqual(['Ve temprano', 'Lleva efectivo', 'a', 'b', 'c'])
    expect(g.etiquette).toHaveLength(3)
    expect(g.setting).toBe('mixto')
    expect(g.sources).toEqual(SOURCES)
    expect(g.model).toBe('claude-haiku-5-5')
    expect(g.createdAt).toBe(NOW_ISO)
  })
  it('limpia cadenas vacías y valores de setting desconocidos', () => {
    const g = toPlaceGuide('abc', { ...ok, history: '  ', duration: '', setting: 'cueva' }, [], 'm', NOW_ISO)
    expect(g.history).toBeNull()
    expect(g.duration).toBeNull()
    expect(g.setting).toBeNull()
  })
  it('devuelve la forma unknown si status no es ok o falta la intro', () => {
    for (const input of [{ ...ok, status: 'unknown' }, { ...ok, intro: '' }, { ...ok, intro: null }, null, undefined, 'x', 42, {}]) {
      const g = toPlaceGuide('abc', input, SOURCES, 'm', NOW_ISO)
      expect(g).toEqual({
        placeId: 'abc',
        status: 'unknown',
        intro: null,
        history: null,
        highlights: [],
        tips: [],
        etiquette: [],
        duration: null,
        bestTime: null,
        setting: null,
        sources: [],
        model: 'm',
        createdAt: NOW_ISO,
      })
    }
  })
})

describe('GUIDE_SCHEMA', () => {
  it('exige todas las claves y prohíbe extras', () => {
    const props = Object.keys(GUIDE_SCHEMA.properties as object)
    expect([...(GUIDE_SCHEMA.required as string[])].sort()).toEqual([...props].sort())
    expect(GUIDE_SCHEMA.additionalProperties).toBe(false)
  })
})

describe('isGuideFresh', () => {
  const now = new Date(NOW_ISO)
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
  it('una guía ok caduca a los 180 días', () => {
    expect(isGuideFresh({ status: 'ok', createdAt: ago(GUIDE_TTL_DAYS - 1) }, now)).toBe(true)
    expect(isGuideFresh({ status: 'ok', createdAt: ago(GUIDE_TTL_DAYS + 1) }, now)).toBe(false)
  })
  it('una guía unknown caduca a los 30 días', () => {
    expect(isGuideFresh({ status: 'unknown', createdAt: ago(GUIDE_UNKNOWN_TTL_DAYS - 1) }, now)).toBe(true)
    expect(isGuideFresh({ status: 'unknown', createdAt: ago(GUIDE_UNKNOWN_TTL_DAYS + 1) }, now)).toBe(false)
  })
  it('una fecha inválida no es fresca', () => {
    expect(isGuideFresh({ status: 'ok', createdAt: 'nada' }, now)).toBe(false)
  })
})

describe('pickWikiTitle', () => {
  it('elige la coincidencia exacta ignorando acentos y mayúsculas', () => {
    expect(pickWikiTitle('Sagrada Familia', ['Sagrada Familia'])).toBe('Sagrada Familia')
    expect(pickWikiTitle('SENSŌ-JI', ['Sensō-ji'])).toBe('Sensō-ji')
  })
  it('acepta inclusión de palabras significativas', () => {
    expect(pickWikiTitle('Templo Senso-ji', ['Senso-ji'])).toBe('Senso-ji')
    expect(pickWikiTitle('Museo del Prado', ['Museo Nacional del Prado'])).toBe('Museo Nacional del Prado')
  })
  it('ignora paréntesis y palabras vacías', () => {
    expect(pickWikiTitle('La Alhambra', ['Alhambra (desambiguación)'])).toBe('Alhambra (desambiguación)')
  })
  it('prefiere el candidato más parecido', () => {
    expect(pickWikiTitle('Alhambra', ['Alhambra (Granada) historia', 'Alhambra'])).toBe('Alhambra')
  })
  it('devuelve null si ninguno se parece o no hay palabras', () => {
    expect(pickWikiTitle('Café Central', ['Torre Eiffel', 'Louvre'])).toBeNull()
    expect(pickWikiTitle('de la', ['Algo'])).toBeNull()
    expect(pickWikiTitle('Algo', [])).toBeNull()
  })
})

describe('buildGuidePrompt', () => {
  const { system, user } = buildGuidePrompt({
    name: 'Senso-ji',
    address: 'Asakusa, Tokio',
    types: ['temple'],
    extracts: [{ title: 'Senso-ji', lang: 'es', text: 'Es un templo budista.' }],
  })
  it('incluye nombre, dirección, tipos y extractos delimitados', () => {
    expect(user).toContain('Senso-ji')
    expect(user).toContain('Asakusa, Tokio')
    expect(user).toContain('temple')
    expect(user).toContain('Es un templo budista.')
    expect(user).toContain('<extracto')
    expect(user).toContain('</extracto>')
  })
  it('el system es fijo', () => {
    expect(buildGuidePrompt({ name: 'Otro', extracts: [] }).system).toBe(system)
    expect(system).toContain('unknown')
  })
  it('indica cuando no hay extractos', () => {
    expect(buildGuidePrompt({ name: 'Otro', extracts: [] }).user).toContain('No hay extractos')
  })
})
