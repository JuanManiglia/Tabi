import { Pressable, ScrollView, Text, View } from 'react-native'
import { Image } from 'expo-image'
import type { CatalogPlace } from '@/lib/create/types'
import { photoSource } from '../../data/photos'
import { pad2 } from '../../data/places'
import { font, useTheme } from '../../theme'
import { stayLabel } from '../TimeGrid'

export type SheetDay = { number: number; title: string; count: number; here: boolean; room: boolean }

// Hoja de una parada del borrador (o de un lugar que no cupo): qué es y a qué día va.
export function StopSheet({ name, place, cityName, mode, suggested, days, single, big, onPick, onKeep, onRemove, onClose }: {
  name: string
  place: CatalogPlace | null
  cityName: string
  mode: 'stop' | 'left'
  suggested: boolean
  days: SheetDay[]
  single: boolean // la ciudad solo tiene un día: no hay a dónde moverla
  big: boolean
  onPick: (cityDay: number) => void
  onKeep: (() => void) | null
  onRemove: (() => void) | null
  onClose: () => void
}) {
  const t = useTheme()
  const photo = place?.photoUrl ?? null
  const facts = [
    suggested ? (place?.passing ? 'DE PASO' : 'SUGERIDO') : null,
    place && place.stayMin > 0 ? stayLabel(place.stayMin) : null,
    place?.area ? place.area.toUpperCase() : null,
  ].filter(Boolean).join(' · ')
  const onPhoto = photo ? '#F2F0EA' : t.fg
  return (
    <ScrollView>
      <View style={{ minHeight: photo ? 170 : 72, justifyContent: 'flex-end', backgroundColor: photo ? t.photo : t.panel }}>
        {photo ? <Image source={photoSource(photo)} contentFit="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessible={false} /> : null}
        <View style={{ paddingLeft: 20, paddingRight: photo ? 20 : 60, paddingBottom: 10, paddingTop: photo ? 56 : 20, experimental_backgroundImage: photo ? 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0) 100%)' : undefined }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 28, lineHeight: 32, color: onPhoto, textTransform: 'uppercase', letterSpacing: 0.4 }}>{name}</Text>
          {place?.nameJa ? <Text style={{ fontFamily: font.jp, fontSize: 16, color: onPhoto }}>{place.nameJa}</Text> : null}
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center' }}>
          <View style={{ width: 40, height: 4, backgroundColor: photo ? 'rgba(242,240,234,0.7)' : t.line }} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: 8, right: 8, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: photo ? 'rgba(0,0,0,0.6)' : t.bg }}>
          <Text style={{ fontFamily: font.mono600, fontSize: 16, color: onPhoto }}>✕</Text>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 10 }}>
        {facts ? <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{facts}</Text> : null}
        {place?.why ? <Text style={{ fontFamily: font.sans, fontSize: 14, lineHeight: 20, color: t.body }}>{place.why}</Text> : null}
        {mode === 'stop' && single ? (
          <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>{cityName} solo tiene un día en el viaje, así que no hay otro al que moverla. Dale más días a la ciudad arriba, en «Ciudades».</Text>
        ) : (
          <>
            <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>{mode === 'stop' ? 'MOVER A OTRO DÍA DE' : 'AÑADIR A UN DÍA DE'} {cityName.toUpperCase()}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, rowGap: 6 }}>
              {days.map((d, i) => (
                <View key={d.number} style={{ width: big ? '50%' : '25%', paddingHorizontal: 3 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: d.here, selected: d.here }}
                    accessibilityLabel={`Día ${d.number}, ${d.title}. ${d.here ? 'Está aquí' : `${d.count === 1 ? '1 parada' : `${d.count} paradas`}${d.room ? ', con hueco' : ''}`}`}
                    disabled={d.here}
                    onPress={() => onPick(i + 1)}
                    style={{
                      flexGrow: 1, minHeight: 64, paddingVertical: 6, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: d.here ? t.bg : t.panel, borderWidth: d.here ? 2 : 0, borderColor: t.accent,
                      borderTopWidth: d.here ? 2 : 3, borderTopColor: d.here ? t.accent : d.room ? t.ok : t.panel,
                    }}
                  >
                    <Text style={{ fontFamily: font.mono600, fontSize: 13, color: d.here ? t.accentText : t.fg }}>DÍA {pad2(d.number)}</Text>
                    <Text style={{ fontFamily: font.mono600, fontSize: 9, color: d.here ? t.accentText : t.dim, letterSpacing: 0.6, textAlign: 'center' }}>{d.here ? 'AQUÍ' : d.count === 1 ? '1 PARADA' : `${d.count} PARADAS`}</Text>
                    {d.room ? <Text style={{ fontFamily: font.mono600, fontSize: 9, color: t.ok, letterSpacing: 0.6, textAlign: 'center' }}>CON HUECO</Text> : null}
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        )}
        {onKeep ? (
          <Pressable accessibilityRole="button" onPress={onKeep} style={{ minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', backgroundColor: t.panel }}>
            <Text style={{ fontFamily: font.cond700, fontSize: 16, color: t.ok, textTransform: 'uppercase', letterSpacing: 0.4 }}>Me la quedo: ya no es sugerida</Text>
          </Pressable>
        ) : null}
        {onRemove ? (
          <>
            <Pressable accessibilityRole="button" onPress={onRemove} style={{ minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, justifyContent: 'center', backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.warn }}>
              <Text style={{ fontFamily: font.cond700, fontSize: 16, color: t.warn, textTransform: 'uppercase', letterSpacing: 0.4 }}>Quitar del viaje</Text>
            </Pressable>
            <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.dim }}>Si la quitas, su hueco queda libre: no entra otra en su lugar.</Text>
          </>
        ) : null}
      </View>
    </ScrollView>
  )
}
