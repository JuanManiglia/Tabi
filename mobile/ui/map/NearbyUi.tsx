import { useEffect, useRef, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { Image } from 'expo-image'
import { Marker } from 'react-native-maps'
import { photoSrc } from '../../data/cards'
import { photoSource } from '../../data/photos'
import { font, useTheme } from '../../theme'
import { Tap } from '../index'
import { formatDistance } from '@/lib/places/nearby'
import type { Poi, PoiGroup } from '@/lib/places/nearby'
import { mondayIndex, openStatus, ratingLabel, telUrl, webHost } from '@/lib/places/card'
import type { PlaceCard } from '@/lib/places/card'

const FILTERS: [PoiGroup | null, string][] = [
  [null, 'TODO'], ['food', 'COMIDA'], ['temple', 'TEMPLOS'], ['shop', 'TIENDAS'], ['view', 'MIRADORES Y PARQUES'], ['culture', 'CULTURA'],
]

const ICONS: Record<PoiGroup, number> = {
  food: require('../../assets/images/poi/food.png'),
  temple: require('../../assets/images/poi/temple.png'),
  shop: require('../../assets/images/poi/shop.png'),
  view: require('../../assets/images/poi/view.png'),
  culture: require('../../assets/images/poi/culture.png'),
}

// Pictograma del grupo, teñido.
export function PoiIcon({ group, size, color, onLoad }: { group: PoiGroup | null; size: number; color: string; onLoad?: () => void }) {
  if (!group) return null
  return <Image source={ICONS[group]} tintColor={color} contentFit="contain" onLoad={onLoad} style={{ width: size, height: size }} accessible={false} />
}

// Marca cuadrada del mapa: colores fijos, como las demás.
export function PoiMark({ group, on, onLoad }: { group: PoiGroup | null; on: boolean; onLoad?: () => void }) {
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? '#F2F0EA' : '#0F1012', borderWidth: 1.5, borderColor: on ? '#0F1012' : '#F2F0EA' }}>
      <PoiIcon group={group} size={14} color={on ? '#0F1012' : '#F2F0EA'} onLoad={onLoad} />
    </View>
  )
}

export function PoiMarker({ poi, on, onPress }: { poi: Poi; on: boolean; onPress: () => void }) {
  const marker = useRef<React.ComponentRef<typeof Marker>>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // Android pinta la marca como una foto de la vista y puede hacerla antes de que
  // cargue el pictograma: se repinta al cargar y al cambiar la selección.
  const redraw = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => marker.current?.redraw(), 150)
  }
  useEffect(() => {
    redraw()
    return () => clearTimeout(timer.current)
  }, [on])
  return (
    <Marker ref={marker} coordinate={{ latitude: poi.lat, longitude: poi.lng }} anchor={{ x: 0.5, y: 0.5 }} zIndex={on ? 4 : 0} onPress={onPress} accessibilityLabel={`${poi.label}: ${poi.name}`}>
      <View collapsable={false} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <PoiMark group={poi.group} on={on} onLoad={redraw} />
      </View>
    </Marker>
  )
}

// Nombre junto a la marca.
export function PoiTag({ name, side }: { name: string; side: 'right' | 'left' }) {
  // El margen deja libre media marca (11) más la separación (4).
  return (
    <View collapsable={false} style={{ paddingLeft: side === 'right' ? 15 : 0, paddingRight: side === 'left' ? 15 : 0 }}>
      <View style={{ maxWidth: 150, paddingHorizontal: 5, paddingVertical: 2, backgroundColor: '#0F1012', borderWidth: 1, borderColor: '#2A2D31' }}>
        <Text numberOfLines={1} allowFontScaling={false} style={{ fontFamily: font.cond600, fontSize: 11, lineHeight: 12, color: '#F2F0EA', textTransform: 'uppercase', includeFontPadding: false }}>{name}</Text>
      </View>
    </View>
  )
}

// Fichas de filtro sobre el mapa.
export function PoiFilters({ value, onChange }: { value: PoiGroup | null; onChange: (g: PoiGroup | null) => void }) {
  const t = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" contentContainerStyle={{ paddingHorizontal: 14, gap: 6 }}>
      {FILTERS.map(([group, text]) => {
        const on = value === group
        return (
          <Pressable key={text} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(group)} style={{ height: 44, minWidth: 44, justifyContent: 'center' }}>
            <View style={{ height: 34, paddingHorizontal: 10, flexDirection: 'row', gap: 5, justifyContent: 'center', alignItems: 'center', backgroundColor: on ? t.fg : t.bg, borderWidth: 1, borderColor: on ? t.fg : t.line }}>
              <PoiIcon group={group} size={12} color={on ? t.bg : t.fg} />
              <Text style={{ fontFamily: font.mono600, fontSize: 10, color: on ? t.bg : t.fg, letterSpacing: 0.8 }}>{text}</Text>
            </View>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

// Tarjeta del punto elegido, sobre la barra de pestañas. La ficha de Google llega
// sola; mientras tanto (o sin ella) se enseña la foto libre del punto.
export function PointCard({ poi, distanceM, fit, canAdd, photo, photoState, card, cardState, onAdd, onClose, onHeight }: {
  poi: Poi
  distanceM: number | null
  fit?: { detourMin: number | null; arriveAt: string | null; openThen: boolean | null } | null // cómo encaja en el día
  canAdd: boolean
  photo: { url: string; credit: string } | null
  photoState: 'loading' | 'none' | 'ready'
  card: PlaceCard | null
  cardState: 'off' | 'loading' | 'ready' | 'missing' // off: sin sesión o demo; missing: no está o falló
  onAdd: (kind: 'stop' | 'via') => void
  onClose: () => void
  onHeight: (h: number) => void
}) {
  const t = useTheme()
  const win = useWindowDimensions()
  const [hoursOpen, setHoursOpen] = useState(false)
  useEffect(() => setHoursOpen(false), [poi.id])
  const type = card?.typeLabel ? card.typeLabel.toUpperCase() : poi.label
  const kicker = distanceM == null ? type : `${type} · ${formatDistance(distanceM)} DE TU RUTA`
  const rating = card ? ratingLabel(card) : null
  const now = new Date()
  const status = card ? openStatus(card, now) : null
  const opening = status?.label || (poi.hours ? `ABRE ${poi.hours}` : '')
  const rest = [opening, poi.cuisine].filter(Boolean).join(' · ')
  // La primera palabra del estado (ABIERTO/CERRADO) va en color.
  const statusText = (label: string) => {
    const word = label.split(' ', 1)[0]
    return <><Text style={{ color: status?.state === 'open' ? t.ok : t.warn }}>{word}</Text>{label.slice(word.length)}</>
  }
  const week = card && card.periods.length > 0 ? card.weekdayText : []
  const host = card?.website ? webHost(card.website) : ''
  const open = (url: string) => { Linking.openURL(url).catch(() => {}) }
  const fits: { text: string; color: string }[] = []
  if (fit?.detourMin != null) fits.push({ text: `+${fit.detourMin} MIN DE DESVÍO`, color: t.fg })
  if (fit?.arriveAt && fit.openThen != null) fits.push({ text: `${fit.openThen ? 'ABIERTO' : 'CERRADO'} CUANDO PASAS (${fit.arriveAt})`, color: fit.openThen ? t.ok : t.warn })
  const spokenFacts = [card?.rating != null ? `Valoración ${card.rating.toFixed(1)} sobre 5${card.ratingCount != null ? `, ${card.ratingCount} reseñas` : ''}` : null, rest].filter(Boolean).join('. ')
  const googlePhotos = card ? card.photos.slice(0, 5) : []
  const shots = googlePhotos.length > 0 ? googlePhotos.map(n => photoSrc(n, 400)) : photo ? [photo.url] : []
  const credit = googlePhotos.length > 0 ? 'GOOGLE' : photo?.credit
  const frame = { width: 128, height: 96, borderWidth: 1, borderColor: t.line } as const
  const small = { fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 } as const
  const button = (kind: 'stop' | 'via', text: string, a11y: string) => (
    <Tap accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ disabled: !canAdd }} disabled={!canAdd} onPress={() => onAdd(kind)} style={{ flex: kind === 'via' ? 1.3 : 1, height: 46, alignItems: 'center', justifyContent: 'center', opacity: canAdd ? 1 : 0.4, backgroundColor: kind === 'stop' ? t.accent : undefined, borderWidth: kind === 'via' ? 1.5 : 0, borderColor: t.fg }}>
      <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 15, color: kind === 'stop' ? t.onAccent : t.fg, textTransform: 'uppercase', letterSpacing: 0.6 }}>{text}</Text>
    </Tap>
  )
  // Filas de datos, como en Google Maps: rótulo fijo a la izquierda y valor.
  const line = { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: t.line } as const
  const value = { flex: 1, fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body } as const
  const heading = (text: string) => <Text style={{ ...small, width: 76 }}>{text}</Text>
  const linkRow = (label: string, text: string, url: string, a11y: string) => (
    <Pressable accessibilityRole="link" accessibilityLabel={a11y} onPress={() => open(url)} style={line}>
      {heading(label)}
      <Text numberOfLines={1} style={value}>{text}</Text>
    </Pressable>
  )
  const hoursRow = status?.label || week.length > 0 ? (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Horario. ${status?.label ?? ''}`} accessibilityState={{ expanded: hoursOpen }} disabled={week.length === 0} onPress={() => setHoursOpen(v => !v)} style={line}>
        {heading('HORARIO')}
        <Text style={value}>{status?.label ? statusText(status.label) : 'Ver la semana'}</Text>
        {week.length > 0 ? <Text style={small}>{hoursOpen ? '▲' : '▼'}</Text> : null}
      </Pressable>
      {hoursOpen ? (
        <View style={{ paddingLeft: 84, paddingBottom: 8, gap: 4 }}>
          {week.map((day, i) => <Text key={day} style={{ fontFamily: i === mondayIndex(now) ? font.mono600 : font.mono, fontSize: 11, color: i === mondayIndex(now) ? t.fg : t.dim }}>{day}</Text>)}
        </View>
      ) : null}
    </View>
  ) : poi.hours ? (
    <View style={line}>
      {heading('HORARIO')}
      <Text style={value}>ABRE {poi.hours}</Text>
    </View>
  ) : null
  return (
    <View onLayout={e => onHeight(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 118, maxHeight: win.height * 0.6, backgroundColor: t.panel, borderTopWidth: 2, borderTopColor: t.fg, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 10, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <View accessible accessibilityLiveRegion="polite" style={{ flex: 1, gap: 2, paddingTop: 6 }}>
          <Text numberOfLines={1} style={small}>{kicker}</Text>
          <Text numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 20, lineHeight: 23, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{poi.name}</Text>
          {poi.nameJa ? <Text numberOfLines={1} accessibilityLanguage="ja-JP" style={{ fontFamily: font.jp, fontSize: 13, color: t.dim }}>{poi.nameJa}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la tarjeta del punto" onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>×</Text>
        </Pressable>
      </View>
      {/* Lo único que se desplaza si no cabe: la cabecera y los botones quedan fijos */}
      <ScrollView key={poi.id} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 6 }}>
        {rating || rest ? (
          <Text numberOfLines={1} accessibilityLabel={spokenFacts} style={small}>
            {rating ? <Text style={{ color: t.fg }}>{rating}</Text> : null}
            {rating && rest ? ' · ' : ''}{status?.label ? <>{statusText(status.label)}{poi.cuisine ? ` · ${poi.cuisine}` : ''}</> : rest}
          </Text>
        ) : null}
        {fits.length > 0 ? (
          <Text style={small}>
            {fits.map((f, i) => <Text key={f.text} style={{ color: f.color }}>{i > 0 ? <Text style={{ color: t.dim }}> · </Text> : null}{f.text}</Text>)}
          </Text>
        ) : null}
        {shots.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={`Fotos de ${poi.name}`} style={{ height: 96, flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
            {shots.map(url => <Image key={url} source={photoSource(url)} contentFit="cover" transition={150} style={frame} accessible={false} />)}
          </ScrollView>
        ) : cardState === 'loading' ? (
          <View accessible accessibilityLabel="Buscando fotos" style={{ flexDirection: 'row', gap: 6 }}>
            <View style={{ width: 128, height: 96, backgroundColor: t.line }} />
            <View style={{ width: 128, height: 96, backgroundColor: t.line }} />
          </View>
        ) : (
          <View accessible accessibilityLabel={photoState === 'loading' ? 'Buscando foto' : 'Sin foto'} style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: t.dim }}>
            <PoiIcon group={poi.group} size={28} color={t.fg} />
            <Text style={{ fontFamily: font.mono600, fontSize: 9, color: t.dim, letterSpacing: 0.8 }}>{photoState === 'loading' ? '…' : 'SIN FOTO'}</Text>
          </View>
        )}
        {shots.length > 0 && credit ? <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 9, color: t.dim, letterSpacing: 0.7, textTransform: 'uppercase' }}>{googlePhotos.length > 0 ? 'FOTOS' : 'FOTO'}: {credit}</Text> : null}
        {card?.summary ? <Text numberOfLines={3} style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{card.summary}</Text> : null}
        {cardState === 'loading' ? <Text style={small}>CARGANDO FICHA…</Text> : null}
        <View>
          {card?.address ? (
            <View style={line}>
              {heading('DIRECCIÓN')}
              <Text numberOfLines={2} style={value}>{card.address}</Text>
            </View>
          ) : null}
          {hoursRow}
          {host ? linkRow('WEB', host, card!.website!, `Abrir la web, ${host}`) : null}
          {card?.phone ? linkRow('TELÉFONO', card.phone, telUrl(card.phone), `Llamar al ${card.phone}`) : null}
          {card?.mapsUrl ? linkRow('GOOGLE MAPS', 'ABRIR EN GOOGLE MAPS ↗', card.mapsUrl, 'Abrir en Google Maps') : null}
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {button('stop', '+ Parada', `Añadir ${poi.name} como parada`)}
        {button('via', '+ Punto de guía', `Añadir ${poi.name} como punto de guía`)}
      </View>
    </View>
  )
}
