// Foto libre de un punto del mapa: lectura de las respuestas de Wikidata y
// Wikimedia Commons. Módulo PURO: sin red, sin React.

export type CommonsImage = { url: string; author: string | null; license: string | null }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : undefined)
const field = (v: unknown, key: string): unknown => (isObj(v) ? v[key] : undefined)

// Respuesta de `wbgetclaims` (propiedad P18, imagen) → 'File:Nombre.jpg'.
export function parseP18(json: unknown): string | null {
  const claim = first(field(field(json, 'claims'), 'P18'))
  const name = str(field(field(field(claim, 'mainsnak'), 'datavalue'), 'value'))
  return name ? `File:${name}` : null
}

// El autor llega como HTML: se deja el texto, recortado.
function plain(v: unknown): string | null {
  const html = str(field(v, 'value'))
  if (!html) return null
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  return text.slice(0, 60).trim() || null
}

// Respuesta de `prop=imageinfo` → miniatura y crédito.
export function parseImageInfo(json: unknown): CommonsImage | null {
  const pages = field(field(json, 'query'), 'pages')
  if (!isObj(pages)) return null
  for (const key of Object.keys(pages)) {
    const info = first(field(pages[key], 'imageinfo'))
    const url = str(field(info, 'thumburl'))
    if (!url || url.indexOf('https://') !== 0) continue
    const meta = field(info, 'extmetadata')
    return { url, author: plain(field(meta, 'Artist')), license: plain(field(meta, 'LicenseShortName')) }
  }
  return null
}
