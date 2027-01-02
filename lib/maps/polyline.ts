// Polilíneas codificadas de Google (precisión 5). Módulo PURO: lo comparten la web,
// /api/route-times y la app nativa.

type Point = { lat: number; lng: number }

// Texto roto o cortado → [] (nunca un trazado a medias).
export function decodePolyline(encoded: string): Point[] {
  if (typeof encoded !== 'string') return []
  const out: Point[] = []
  let index = 0, lat = 0, lng = 0
  // Siguiente número del texto; null si se corta o trae un carácter que no vale.
  const next = (): number | null => {
    let shift = 0, n = 0, b: number
    do {
      b = encoded.charCodeAt(index++) - 63
      if (!(b >= 0 && b <= 63) || shift > 30) return null
      n |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    return n & 1 ? ~(n >> 1) : n >> 1
  }
  while (index < encoded.length) {
    const dLat = next()
    const dLng = dLat === null ? null : next()
    if (dLat === null || dLng === null) return []
    lat += dLat
    lng += dLng
    if (Math.abs(lat) > 90e5 || Math.abs(lng) > 180e5) return []
    out.push({ lat: lat / 1e5, lng: lng / 1e5 })
  }
  return out
}

export function encodePolyline(points: Point[]): string {
  let out = ''
  let lat = 0, lng = 0
  const push = (delta: number) => {
    let n = delta < 0 ? ~(delta << 1) : delta << 1
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63)
      n >>= 5
    }
    out += String.fromCharCode(n + 63)
  }
  for (const p of points) {
    const a = Math.round(p.lat * 1e5), b = Math.round(p.lng * 1e5)
    push(a - lat)
    push(b - lng)
    lat = a
    lng = b
  }
  return out
}
