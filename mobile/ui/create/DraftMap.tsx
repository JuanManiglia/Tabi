import { useEffect, useMemo, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import MapView, { Marker, Polyline } from 'react-native-maps'
import { formatLeg, routeLegs } from '@/lib/create/legs'
import type { RouteLeg, RoutePoint } from '@/lib/create/legs'
import type { Draft } from '@/lib/create/draft'
import type { CatalogPlace } from '@/lib/create/types'
import { font, useTheme } from '../../theme'
import { DARK_MAP } from '../mapStyle'

const coord = (p: RoutePoint) => ({ latitude: p.lat, longitude: p.lng })

// «Ruta: Tokio, Kioto. Excursiones: Nara desde Kioto.»
function summary(points: RoutePoint[], legs: RouteLeg[]): string {
  const bases = points.filter(p => !p.excursion).map(p => p.name).join(', ')
  const trips = legs.filter(l => l.excursion).map(l => `${l.to.name} desde ${l.from.name}`).join(', ')
  return `Ruta: ${bases}.${trips ? ` Excursiones: ${trips}.` : ''}`
}

const legValue = (l: RouteLeg) => (l.minutes == null ? `≈ ${l.km} KM` : `TREN ${formatLeg(l.minutes)}`)

// Mapa de la ruta entre ciudades del borrador y la lista de sus tramos. Con
// menos de dos ciudades no pinta nada.
export function DraftMap({ draft, places, height = 280 }: { draft: Draft; places: CatalogPlace[]; height?: number }) {
  const t = useTheme()
  const map = useRef<MapView>(null)
  const { points, legs } = useMemo(() => routeLegs(draft.cityDays, places), [draft, places])
  const key = points.map(p => `${p.city}:${p.base ?? ''}`).join(',')
  const show = points.length >= 2

  // Los marcadores siguen redibujándose un momento y luego se congelan: con
  // tracksViewChanges={false} desde el principio, en Android algunos se capturan
  // antes de pintar el número y salen vacíos (ver la pestaña Mapa).
  const [tracked, setTracked] = useState<string | null>(null)
  const look = `${key}|${t.isDark}`
  useEffect(() => {
    const id = setTimeout(() => setTracked(look), 800)
    return () => clearTimeout(id)
  }, [look])

  const fit = () => {
    if (!show) return
    map.current?.fitToCoordinates(points.map(coord), { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: false })
  }
  useEffect(() => {
    const id = setTimeout(fit, 250)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, height])

  if (!show) return null

  const bases = points.filter(p => !p.excursion)

  return (
    <View style={{ gap: 2 }}>
      <View accessible accessibilityRole="image" accessibilityLabel={summary(points, legs)} style={{ height, backgroundColor: t.map, overflow: 'hidden' }}>
        <MapView
          ref={map}
          style={{ flex: 1 }}
          customMapStyle={t.isDark ? DARK_MAP : []}
          userInterfaceStyle={t.isDark ? 'dark' : 'light'}
          showsCompass={false}
          showsMyLocationButton={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          onMapReady={fit}
          initialRegion={{ latitude: 36.2, longitude: 138.2, latitudeDelta: 12, longitudeDelta: 12 }}
        >
          {bases.length > 1 ? <Polyline coordinates={bases.map(coord)} strokeColor={t.accent} strokeWidth={3} /> : null}
          {legs.filter(l => l.excursion).map(l => (
            <Polyline key={`${l.from.city}-${l.to.city}`} coordinates={[coord(l.from), coord(l.to)]} strokeColor={t.isDark ? '#9DA1A6' : '#5C6166'} strokeWidth={2} lineDashPattern={[8, 6]} />
          ))}
          {points.map((p, i) => (
            <Marker
              key={p.city}
              coordinate={coord(p)}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={p.excursion ? 1 : 2}
              tracksViewChanges={tracked !== look}
              accessibilityLabel={`${i + 1}. ${p.name}${p.excursion ? ', excursión' : ''}`}
            >
              <View style={{ width: 28, height: 28, backgroundColor: p.excursion ? t.bg : t.accent, borderWidth: p.excursion ? 1.5 : 2, borderColor: p.excursion ? t.dim : '#0F1012', alignItems: 'center', justifyContent: 'center' }}>
                <Text allowFontScaling={false} style={{ fontSize: 12, fontWeight: '700', color: p.excursion ? t.fg : t.onAccent, includeFontPadding: false }}>{i + 1}</Text>
              </View>
            </Marker>
          ))}
        </MapView>
      </View>

      {legs.map(l => (
        <View
          key={`${l.from.city}-${l.to.city}`}
          accessible
          accessibilityLabel={`${l.excursion ? 'Excursión' : 'Traslado'} de ${l.from.name} a ${l.to.name}: ${l.minutes == null ? `${l.km} kilómetros en línea recta` : `en tren, ${formatLeg(l.minutes).replace('≈', 'unos').toLowerCase()}`}`}
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 2, minHeight: 40, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: l.excursion ? t.line : t.accent }}
        >
          <Text style={{ flexShrink: 1, fontFamily: font.cond700, fontSize: 16, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{l.from.name} → {l.to.name}</Text>
          <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.fg, letterSpacing: 0.6 }}>{legValue(l)}</Text>
        </View>
      ))}
      <Text style={{ marginTop: 4, fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim }}>Tiempos orientativos del trayecto más rápido.</Text>
    </View>
  )
}
