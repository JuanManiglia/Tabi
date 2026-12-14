import { describe, expect, it } from 'vitest'
import {
  GUIDE_SCHEMA,
  GUIDE_TTL_DAYS,
  GUIDE_UNKNOWN_TTL_DAYS,
  GUIDE_VERSION,
  articleIndexOf,
  buildGuidePrompt,
  isGuideFresh,
  isInJapan,
  pickWikiTitle,
  searchVariants,
  toPlaceGuide,
  wikidataFacts,
} from '../guide'

const NOW_ISO = '2026-12-08T10:00:00.000Z'
const SOURCES = [{ title: 'Senso-ji', url: 'https://es.wikipedia.org/wiki/Senso-ji' }]

const LINKS = [{ kind: 'japonismo' as const, title: 'Senso-ji', url: 'https://japonismo.com/blog/sensoji' }]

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
  articleIndex: 0,
}

describe('toPlaceGuide', () => {
  it('mapea la salida correcta y recorta listas y espacios', () => {
    const g = toPlaceGuide('abc', ok, SOURCES, 'claude-haiku-5-5', NOW_ISO, LINKS)
    expect(g.status).toBe('ok')
    expect(g.intro).toBe('Templo budista más antiguo de Tokio.')
    expect(g.highlights).toHaveLength(5)
    expect(g.tips).toEqual(['Ve temprano', 'Lleva efectivo', 'a', 'b', 'c'])
    expect(g.etiquette).toHaveLength(3)
    expect(g.setting).toBe('mixto')
    expect(g.sources).toEqual(SOURCES)
    expect(g.links).toEqual(LINKS)
    expect(g.version).toBe(GUIDE_VERSION)
    expect(g.model).toBe('claude-haiku-5-5')
    expect(g.createdAt).toBe(NOW_ISO)
  })
  it('limpia cadenas vacías y valores de setting desconocidos', () => {
    const g = toPlaceGuide('abc', { ...ok, history: '  ', duration: '', setting: 'cueva' }, [], 'm', NOW_ISO, [])
    expect(g.history).toBeNull()
    expect(g.duration).toBeNull()
    expect(g.setting).toBeNull()
  })
  it('acepta la franja de visita solo si es válida', () => {
    const hours = (visitHours: unknown) => toPlaceGuide('abc', { ...ok, visitHours }, SOURCES, 'm', NOW_ISO, LINKS).visitHours
    expect(hours({ opens: '6:00', closes: '17:00', what: ' pabellón principal ' })).toEqual({ opens: '06:00', closes: '17:00', what: 'pabellón principal' })
    expect(hours(null)).toBeNull()
    expect(hours(undefined)).toBeNull()
    expect(hours({ opens: '17:00', closes: '06:00', what: 'x' })).toBeNull() // al revés
    expect(hours({ opens: '25:00', closes: '26:00', what: 'x' })).toBeNull()
    expect(hours({ opens: 'mañana', closes: '17:00', what: 'x' })).toBeNull()
    expect(hours({ opens: '09:00', closes: '17:00', what: '' })).toBeNull()
  })

  it('devuelve la forma unknown si status no es ok o falta la intro', () => {
    for (const input of [{ ...ok, status: 'unknown' }, { ...ok, intro: '' }, { ...ok, intro: null }, null, undefined, 'x', 42, {}]) {
      const g = toPlaceGuide('abc', input, SOURCES, 'm', NOW_ISO, LINKS)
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
        visitHours: null,
        sources: [],
        links: [],
        version: GUIDE_VERSION,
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
  it('articleIndex y setting usan anyOf (la API rechaza enum sobre type con null)', () => {
    const props = GUIDE_SCHEMA.properties as Record<string, Record<string, unknown>>
    expect(props.articleIndex.anyOf).toEqual([{ type: 'integer' }, { type: 'null' }])
    expect(props.articleIndex.type).toBeUndefined()
    expect(props.setting.anyOf).toBeDefined()
  })
})

describe('isGuideFresh', () => {
  const now = new Date(NOW_ISO)
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
  it('una guía ok caduca a los 180 días', () => {
    expect(isGuideFresh({ status: 'ok', createdAt: ago(GUIDE_TTL_DAYS - 1), version: GUIDE_VERSION }, now)).toBe(true)
    expect(isGuideFresh({ status: 'ok', createdAt: ago(GUIDE_TTL_DAYS + 1), version: GUIDE_VERSION }, now)).toBe(false)
  })
  it('una guía unknown caduca a los 30 días', () => {
    expect(isGuideFresh({ status: 'unknown', createdAt: ago(GUIDE_UNKNOWN_TTL_DAYS - 1), version: GUIDE_VERSION }, now)).toBe(true)
    expect(isGuideFresh({ status: 'unknown', createdAt: ago(GUIDE_UNKNOWN_TTL_DAYS + 1), version: GUIDE_VERSION }, now)).toBe(false)
  })
  it('una fecha inválida no es fresca', () => {
    expect(isGuideFresh({ status: 'ok', createdAt: 'nada' }, now)).toBe(false)
  })
  it('una guía de versión anterior (o sin versión) no es fresca', () => {
    expect(isGuideFresh({ status: 'ok', createdAt: ago(1) }, now)).toBe(false)
    expect(isGuideFresh({ status: 'ok', createdAt: ago(1), version: GUIDE_VERSION - 1 }, now)).toBe(false)
    expect(isGuideFresh({ status: 'ok', createdAt: ago(1), version: GUIDE_VERSION }, now)).toBe(true)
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
  it('casa con y sin guion (Kiyomizu-dera / Kiyomizudera)', () => {
    expect(pickWikiTitle('Kiyomizu-dera', ['Kiyomizudera'])).toBe('Kiyomizudera')
    expect(pickWikiTitle('Kiyomizudera', ['Kiyomizu-dera'])).toBe('Kiyomizu-dera')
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

describe('buildGuidePrompt con datos y candidatos', () => {
  const { system, user } = buildGuidePrompt({
    name: 'Kiyomizu-dera',
    extracts: [],
    facts: ['Fundación: 778', 'Web oficial: https://www.kiyomizudera.or.jp/'],
    articleCandidates: ['Kiyomizu-dera, el templo del agua pura', 'Qué ver en Kioto'],
  })
  it('añade los datos de Wikidata en su sección', () => {
    expect(user).toContain('Datos de Wikidata')
    expect(user).toContain('- Fundación: 778')
  })
  it('numera los candidatos desde 0', () => {
    expect(user).toContain('0. Kiyomizu-dera, el templo del agua pura')
    expect(user).toContain('1. Qué ver en Kioto')
  })
  it('sin datos ni candidatos no añade secciones, y el system es el mismo', () => {
    const plain = buildGuidePrompt({ name: 'Kiyomizu-dera', extracts: [] })
    expect(plain.user).not.toContain('Wikidata')
    expect(plain.user).not.toContain('Artículos candidatos')
    expect(plain.system).toBe(system)
    expect(system).toContain('articleIndex')
    expect(system).toContain('japonés')
  })
})

describe('buildGuidePrompt con cercanos y resumen de Google', () => {
  const { system, user } = buildGuidePrompt({
    name: 'Koyasu-no-to Pagoda',
    extracts: [],
    nearby: [{ title: 'Kiyomizu-dera', lang: 'es', text: 'Templo con una pagoda de tres pisos.', distanceM: 85.4 }],
    googleSummary: ' Pagoda de tres pisos. ',
  })
  it('pone los cercanos en su sección etiquetada y el resumen aparte', () => {
    expect(user).toContain('NO son este lugar')
    expect(user).toContain('<cercano idioma="es" titulo="Kiyomizu-dera" distancia="85 m">')
    expect(user).toContain('Resumen de Google')
    expect(user).toContain('Pagoda de tres pisos.')
  })
  it('el system explica cómo usar los cercanos y relaja articleIndex', () => {
    expect(system).toContain('lugares cercanos')
    expect(system).toContain('recinto')
  })
  it('sin cercanos ni resumen no añade secciones', () => {
    const plain = buildGuidePrompt({ name: 'X', extracts: [] }).user
    expect(plain).not.toContain('<cercano')
    expect(plain).not.toContain('Resumen de Google')
  })
})

describe('articleIndexOf', () => {
  it('devuelve el índice válido', () => {
    expect(articleIndexOf({ articleIndex: 1 }, 3)).toBe(1)
    expect(articleIndexOf({ articleIndex: 0 }, 1)).toBe(0)
  })
  it('devuelve null fuera de rango, no entero o sin candidatos', () => {
    expect(articleIndexOf({ articleIndex: 3 }, 3)).toBeNull()
    expect(articleIndexOf({ articleIndex: -1 }, 3)).toBeNull()
    expect(articleIndexOf({ articleIndex: 1.5 }, 3)).toBeNull()
    expect(articleIndexOf({ articleIndex: '1' }, 3)).toBeNull()
    expect(articleIndexOf({ articleIndex: null }, 3)).toBeNull()
    expect(articleIndexOf({ articleIndex: 0 }, 0)).toBeNull()
    expect(articleIndexOf(null, 3)).toBeNull()
    expect(articleIndexOf('x', 3)).toBeNull()
  })
})

describe('isInJapan', () => {
  it('detecta por coordenadas', () => {
    expect(isInJapan(35.0, 135.78)).toBe(true)
    expect(isInJapan(48.85, 2.35)).toBe(false)
    expect(isInJapan(35.0, null)).toBe(false)
  })
  it('detecta por dirección', () => {
    expect(isInJapan(null, null, 'Higashiyama, Kyoto, Japan')).toBe(true)
    expect(isInJapan(undefined, undefined, 'Kioto, Japón')).toBe(true)
    expect(isInJapan(null, null, '東京都 日本')).toBe(true)
    expect(isInJapan(null, null, 'Madrid, España')).toBe(false)
    expect(isInJapan()).toBe(false)
  })
})

describe('searchVariants', () => {
  it('añade la variante sin guion si cambia', () => {
    expect(searchVariants('Kiyomizu-dera')).toEqual(['Kiyomizu-dera', 'Kiyomizudera'])
    expect(searchVariants('Senso - ji')).toEqual(['Senso - ji', 'Sensoji'])
  })
  it('quita sufijos o prefijos genéricos si queda un nombre de 4+ caracteres', () => {
    expect(searchVariants('Koyasu-no-to Pagoda')).toEqual(['Koyasu-no-to Pagoda', 'Koyasunoto Pagoda', 'Koyasu-no-to'])
    expect(searchVariants('Fushimi Inari Shrine')).toEqual(['Fushimi Inari Shrine', 'Fushimi Inari'])
    expect(searchVariants('Templo Senso-ji')).toEqual(['Templo Senso-ji', 'Templo Sensoji', 'Senso-ji'])
    expect(searchVariants('Park Ji')).toEqual(['Park Ji'])
    expect(searchVariants('Museo')).toEqual(['Museo'])
  })
  it('sin guion devuelve solo el nombre', () => {
    expect(searchVariants('Fushimi Inari')).toEqual(['Fushimi Inari'])
    expect(searchVariants('  ')).toEqual([])
  })
})

describe('wikidataFacts', () => {
  const claim = (value: unknown) => ({ mainsnak: { datavalue: { value } } })
  it('extrae fundación, patrimonio UNESCO y web oficial', () => {
    const entity = {
      claims: {
        P571: [claim({ time: '+0778-00-00T00:00:00Z' })],
        P1435: [claim({ id: 'Q9259' })],
        P856: [claim('https://www.kiyomizudera.or.jp/')],
      },
    }
    expect(wikidataFacts(entity)).toEqual([
      'Fundación: 778',
      'Patrimonio de la Humanidad (UNESCO)',
      'Web oficial: https://www.kiyomizudera.or.jp/',
    ])
  })
  it('marca patrimonio genérico y años antes de Cristo', () => {
    const entity = { claims: { P571: [claim({ time: '-0100-00-00T00:00:00Z' })], P1435: [claim({ id: 'Q1234' })] } }
    expect(wikidataFacts(entity)).toEqual(['Fundación: 100 a. C.', 'Patrimonio protegido o catalogado'])
  })
  it('ignora valores raros o ausentes', () => {
    expect(wikidataFacts(null)).toEqual([])
    expect(wikidataFacts({})).toEqual([])
    expect(wikidataFacts({ claims: { P571: [{ mainsnak: { snaktype: 'novalue' } }], P856: [claim('javascript:alert(1)')], P1435: [] } })).toEqual([])
  })
})
