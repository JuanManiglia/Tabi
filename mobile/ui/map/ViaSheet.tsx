import { Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../../theme'
import { Tap } from '../index'
import { routeOfDay, toStop } from '../../data/places'
import { useTrip } from '../../data/tripStore'
import { convertToStop, moveInRoute, removeFromRoute } from './viaActions'

// Hoja de un punto de guía: convertirlo en parada, moverlo en el día o quitarlo.
export function ViaSheet({ tripId, viaId, onClose }: { tripId: string; viaId: string; onClose: () => void }) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const { view } = useTrip(tripId)
  const row = view.places.find(p => p.id === viaId)
  const via = row ? toStop(row) : null
  // Puede haberlo quitado o convertido otra persona del grupo.
  if (!via || !via.via) return null
  const route = routeOfDay(view, via.dayId)
  const at = route.findIndex(s => s.id === via.id)

  const action = (text: string, onPress: () => void, opts: { color?: string; off?: boolean; flex?: number; edge?: string } = {}) => (
    <Tap accessibilityRole="button" accessibilityState={{ disabled: !!opts.off }} disabled={opts.off} onPress={onPress} style={{ flex: opts.flex, minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: t.bg, opacity: opts.off ? 0.35 : 1, borderLeftWidth: opts.edge ? 3 : 0, borderLeftColor: opts.edge }}>
      <Text style={{ fontFamily: font.cond700, fontSize: 16, color: opts.color ?? t.fg, textTransform: 'uppercase', letterSpacing: 0.64 }}>{text}</Text>
    </Tap>
  )

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
        <View style={{ backgroundColor: t.panel, borderTopWidth: 2, borderTopColor: t.accent, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 + insets.bottom, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text accessibilityRole="header" numberOfLines={2} style={{ flex: 1, fontFamily: font.cond700, fontSize: 22, lineHeight: 26, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.3 }}>{via.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
              <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>×</Text>
            </Pressable>
          </View>
          <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.body, marginBottom: 4 }}>La ruta pasa por aquí sin detenerse: no suma tiempo ni cuenta como parada.</Text>
          {action('Convertir en parada', () => { convertToStop(tripId, via); onClose() }, { color: t.ok })}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {action('Mover antes', () => moveInRoute(tripId, route, via.id, -1), { off: at <= 0, flex: 1 })}
            {action('Mover después', () => moveInRoute(tripId, route, via.id, 1), { off: at >= route.length - 1, flex: 1 })}
          </View>
          {action('Quitar', () => { removeFromRoute(tripId, via.id); onClose() }, { color: t.warn, edge: t.warn })}
        </View>
      </View>
    </Modal>
  )
}
