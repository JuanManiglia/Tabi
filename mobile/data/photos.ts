// Fotos remotas de lugares. Wikimedia rechaza (403) el identificador por
// defecto de Android (okhttp), así que a sus fotos se les pone uno propio, sin
// datos personales. Y las miniaturas se piden al servidor de miniaturas, que no
// corta las ráfagas como el de archivos originales.
const WIKI = /^https:\/\/(upload|thumb)\.wikimedia\.org\//
export const PHOTO_HEADERS = { 'User-Agent': 'TabiTravelApp/2.0 (https://tabi-app-six.vercel.app; fotos de lugares)' }

export const photoUri = (url: string): string =>
  (url.startsWith('https://upload.wikimedia.org/') && url.includes('/thumb/') ? url.replace('https://upload.', 'https://thumb.') : url)

// Para `source` de expo-image: la URL tal cual, o con cabeceras si es de Wikimedia.
export function photoSource(url: string | null | undefined): string | { uri: string; headers: Record<string, string> } | null {
  if (!url) return null
  return WIKI.test(url) ? { uri: photoUri(url), headers: PHOTO_HEADERS } : url
}
