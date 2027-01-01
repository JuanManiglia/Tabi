// Fotos remotas de lugares. Wikimedia rechaza (403) el identificador por
// defecto de Android (okhttp), así que a sus fotos se les pone uno propio, sin
// datos personales. Y las miniaturas se piden al servidor de miniaturas, que no
// corta las ráfagas como el de archivos originales.
const WIKI = /^https:\/\/(upload|thumb)\.wikimedia\.org\//
export const PHOTO_HEADERS = { 'User-Agent': 'TabiTravelApp/2.0 (https://tabi-app-six.vercel.app; fotos de lugares)' }

export const photoUri = (url: string): string =>
  (url.startsWith('https://upload.wikimedia.org/') && url.includes('/thumb/') ? url.replace('https://upload.', 'https://thumb.') : url)

// Tamaños que sirve Wikimedia; otros anchos devuelven error.
const WIKI_WIDTHS = [250, 330, 500, 960, 1280]

// Pide la foto al ancho que hace falta: una losa de cuadrícula no necesita 1280 px,
// y decenas de fotos grandes a la vez tardan y Wikimedia las corta.
export function photoSized(url: string, width: number): string {
  const uri = photoUri(url)
  if (WIKI.test(uri)) {
    const want = WIKI_WIDTHS.find(w => w >= width) ?? 1280
    return uri.replace(/\/(\d+)px-([^/]+)$/, (all, now: string, rest: string) => (Number(now) > want ? `/${want}px-${rest}` : all))
  }
  if (uri.startsWith('https://images.unsplash.com/')) return uri.replace(/([?&])w=(\d+)/, (all, sep: string, now: string) => (Number(now) > width ? `${sep}w=${width}` : all))
  return uri
}

// Para `source` de expo-image: la URL tal cual, o con cabeceras si es de Wikimedia.
// `width` es el ancho en píxeles reales que se va a pintar (opcional).
export function photoSource(url: string | null | undefined, width?: number): string | { uri: string; headers: Record<string, string> } | null {
  if (!url) return null
  const uri = width ? photoSized(url, width) : photoUri(url)
  return WIKI.test(url) ? { uri, headers: PHOTO_HEADERS } : uri
}
