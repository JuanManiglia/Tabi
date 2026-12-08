import { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Tap } from './index'
import { searchPlaces } from '../data/search'
import { photoSrc } from '../data/cards'
import { CATEGORY_LABEL } from '../data/places'
import type { PlaceHit } from '@/lib/places/search'

// Hoja para añadir una parada al día: busca el lugar en Google (una consulta por
// búsqueda, no por tecla) o la crea a mano con solo el nombre.
export function AddStop({ dayLabel, near, onClose, onAddHit, onAddManual }: {
  dayLabel: string
  near: { lat: number; lng: number } | null
  onClose: () => void
  onAddHit: (hit: PlaceHit) => void
  onAddManual: (title: string) => void
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [hits, setHits] = useState<PlaceHit[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const text = q.trim()
  const search = async () => {
    if (text.length < 2 || busy) return
    setBusy(true)
    setNotice(null)
    const res = await searchPlaces(text, near)
    setBusy(false)
    if (res.ok) {
      setHits(res.hits)
      return
    }
    setHits(null)
    setNotice(res.reason === 'sin red' ? 'SIN CONEXIÓN: NO SE PUEDE BUSCAR. PUEDES AÑADIRLA A MANO.'
      : res.reason === 'sin sesión' ? 'INICIA SESIÓN PARA BUSCAR LUGARES.'
        : res.reason === 'límite' ? 'HAS LLEGADO AL TOPE DE BÚSQUEDAS DE HOY. PUEDES AÑADIRLA A MANO.'
        : 'LA BÚSQUEDA FALLÓ. INTÉNTALO OTRA VEZ.')
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
        <View style={{ height: '86%', backgroundColor: t.bg, borderTopWidth: 3, borderTopColor: t.accent }}>
          <View style={{ padding: 20, paddingBottom: 12, gap: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>AÑADIR A {dayLabel}</Text>
                <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 28, lineHeight: 30, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.28 }}>Nueva parada</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>×</Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={q}
                onChangeText={setQ}
                onSubmitEditing={() => { void search() }}
                returnKeyType="search"
                autoFocus
                autoCorrect={false}
                placeholder="Templo, restaurante, estación…"
                placeholderTextColor={t.done}
                accessibilityLabel="Nombre del lugar"
                style={{ flex: 1, height: 52, paddingHorizontal: 14, backgroundColor: t.panel, color: t.fg, fontFamily: font.sans, fontSize: 16 }}
              />
              <Tap accessibilityRole="button" accessibilityLabel="Buscar" disabled={text.length < 2 || busy} onPress={() => { void search() }} style={{ width: 96, height: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, opacity: text.length < 2 ? 0.4 : 1 }}>
                {busy ? <ActivityIndicator color={t.onAccent} /> : <Text style={{ fontFamily: font.cond700, fontSize: 16, color: t.onAccent, letterSpacing: 0.8 }}>BUSCAR</Text>}
              </Tap>
            </View>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 + insets.bottom, gap: 8 }}>
            {notice ? (
              <View style={{ paddingHorizontal: 12, paddingVertical: 10, backgroundColor: t.warnBg }}>
                <Text style={{ fontFamily: font.mono, fontSize: 11, lineHeight: 16, color: t.warnText, letterSpacing: 0.44 }}>{notice}</Text>
              </View>
            ) : null}

            {hits && hits.length === 0 ? (
              <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim, letterSpacing: 0.6, paddingVertical: 6 }}>SIN RESULTADOS PARA ESA BÚSQUEDA</Text>
            ) : null}

            {(hits ?? []).map(h => (
              <Tap
                key={h.placeId}
                accessibilityRole="button"
                accessibilityLabel={`Añadir ${h.name}`}
                onPress={() => { onAddHit(h); onClose() }}
                style={{ flexDirection: 'row', minHeight: 76, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.line }}
              >
                <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 4 }}>
                  <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 18, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.18 }}>{h.name}</Text>
                  {h.address ? <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 12, color: t.body }}>{h.address}</Text> : null}
                  <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>{CATEGORY_LABEL[h.category] ?? 'OTRO'}</Text>
                </View>
                {h.photoName ? <Image source={photoSrc(h.photoName, 200)} contentFit="cover" transition={150} style={{ width: 76 }} accessible={false} /> : null}
                <View style={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.accentText }}>+</Text>
                </View>
              </Tap>
            ))}

            {text.length >= 2 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Añadir a mano: ${text}`}
                onPress={() => { onAddManual(text); onClose() }}
                style={{ minHeight: 56, marginTop: 6, paddingHorizontal: 14, paddingVertical: 10, justifyContent: 'center', gap: 3, borderWidth: 1, borderColor: t.line }}
              >
                <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.accentText, letterSpacing: 0.88 }}>AÑADIR A MANO, SIN BUSCAR</Text>
                <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 14, color: t.fg }}>{text}</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
