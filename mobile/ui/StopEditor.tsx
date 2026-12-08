import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Tap } from './index'
import { formatDayDate, pad2 } from '../data/places'
import type { Day, Stop } from '../data/places'

export type StopPatch = { start_time?: string | null; notes?: string | null }

// Hoja de edición de una parada: hora, notas, mover a otro día y borrar.
// No guarda nada por sí misma: avisa al padre, que encola los cambios.
export function StopEditor({ stop, days, onClose, onPatch, onMoveDay, onDelete }: {
  stop: Stop
  days: Day[]
  onClose: () => void
  onPatch: (patch: StopPatch) => void
  onMoveDay: (dayId: string) => void
  onDelete: () => void
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const hasTime = stop.time !== '--:--'
  const [h, setH] = useState(hasTime ? Number(stop.time.slice(0, 2)) : 9)
  const [m, setM] = useState(hasTime ? Number(stop.time.slice(3, 5)) : 0)
  const [timed, setTimed] = useState(hasTime)
  const [notes, setNotes] = useState(stop.notes ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const time = `${pad2(h)}:${pad2(m)}`
  const timeChanged = timed !== hasTime || (timed && time !== stop.time)
  const notesChanged = notes.trim() !== (stop.notes ?? '').trim()
  const dirty = timeChanged || notesChanged

  const save = () => {
    const patch: StopPatch = {}
    if (timeChanged) patch.start_time = timed ? `${time}:00` : null
    if (notesChanged) patch.notes = notes.trim() === '' ? null : notes.trim()
    if (dirty) onPatch(patch)
    onClose()
  }

  const step = (label: string, a11y: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} disabled={!timed} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel, opacity: timed ? 1 : 0.4 }}>
      <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg }}>{label}</Text>
    </Pressable>
  )
  const label = (text: string) => <Text style={{ fontFamily: font.mono600, fontSize: 11, color: t.dim, letterSpacing: 1.1 }}>{text}</Text>
  const others = days.filter(d => d.id !== stop.dayId)

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }} />
        <View style={{ maxHeight: '88%', backgroundColor: t.bg, borderTopWidth: 3, borderTopColor: t.accent }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 20 + insets.bottom, gap: 22 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <View style={{ flex: 1, gap: 4 }}>
                {label('EDITAR PARADA')}
                <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: font.cond700, fontSize: 26, lineHeight: 28, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.26 }}>{stop.title}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar sin guardar" onPress={onClose} hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: t.panel }}>
                <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>×</Text>
              </Pressable>
            </View>

            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                {label('HORA')}
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: timed }} onPress={() => setTimed(v => !v)} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.accentText, letterSpacing: 0.48 }}>{timed ? 'QUITAR HORA' : 'PONER HORA'}</Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {step('−', 'Una hora menos', () => setH(v => (v + 23) % 24))}
                {step('+', 'Una hora más', () => setH(v => (v + 1) % 24))}
                <Text accessibilityLabel={timed ? `Hora ${time}` : 'Sin hora'} style={{ minWidth: 132, textAlign: 'center', fontFamily: font.mono600, fontSize: 44, lineHeight: 50, color: timed ? t.fg : t.done }}>{timed ? time : '--:--'}</Text>
                {step('−', 'Cinco minutos menos', () => setM(v => (v + 55) % 60))}
                {step('+', 'Cinco minutos más', () => setM(v => (v - (v % 5) + 5) % 60))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
                <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>HORAS</Text>
                <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.7 }}>MINUTOS</Text>
              </View>
            </View>

            <View style={{ gap: 10 }}>
              {label('NOTAS')}
              <TextInput
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder="Algo que recordar de esta parada"
                placeholderTextColor={t.done}
                accessibilityLabel="Notas de la parada"
                style={{ minHeight: 84, textAlignVertical: 'top', padding: 12, backgroundColor: t.panel, color: t.fg, fontFamily: font.sans, fontSize: 15, lineHeight: 22 }}
              />
            </View>

            <Tap accessibilityRole="button" onPress={save} style={{ height: 54, backgroundColor: dirty ? t.accent : t.panel, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.cond700, fontSize: 17, color: dirty ? t.onAccent : t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>{dirty ? 'Guardar cambios' : 'Cerrar'}</Text>
            </Tap>

            {others.length > 0 ? (
              <View style={{ gap: 10 }}>
                {label('MOVER A OTRO DÍA')}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {others.map(d => (
                    <Pressable
                      key={d.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Mover al día ${d.number}`}
                      onPress={() => { onMoveDay(d.id); onClose() }}
                      style={{ minWidth: 76, height: 56, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: t.panel }}
                    >
                      <Text style={{ fontFamily: font.mono600, fontSize: 16, color: t.fg }}>DÍA {pad2(d.number)}</Text>
                      <Text style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.54 }}>{formatDayDate(d.date) ?? ''}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirmDelete ? 'Confirmar: borrar la parada' : 'Borrar la parada'}
              onPress={() => {
                if (!confirmDelete) return setConfirmDelete(true)
                onDelete()
                onClose()
              }}
              style={{ height: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.warn, backgroundColor: confirmDelete ? t.warnBg : undefined }}
            >
              <Text style={{ fontFamily: font.cond700, fontSize: 15, color: confirmDelete ? t.warnText : t.warn, textTransform: 'uppercase', letterSpacing: 0.9 }}>
                {confirmDelete ? 'Toca otra vez para borrar' : 'Borrar parada'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
