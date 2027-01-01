import { useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { Tap } from './index'
import { TimeGrid, stayLabel } from './TimeGrid'
import { HoursBar } from './HoursBar'
import type { DayBand } from '@/lib/places/card'
import { formatDayDate, pad2 } from '../data/places'
import type { Day, Stop } from '../data/places'

export type StopPatch = { start_time?: string | null; notes?: string | null; duration_min?: number | null; duration_source?: string | null; visit_open_min?: number | null; visit_close_min?: number | null; is_via?: boolean; end_time?: null }

// Hoja de edición de una parada: hora, duración, notas, mover a otro día y borrar.
// No guarda nada por sí misma: avisa al padre, que encola los cambios.
export function StopEditor({ stop, days, estimate, autoStayMin, official, onClose, onPatch, onMoveDay, onDelete, canBeVia }: {
  stop: Stop
  // Hora calculada de la parada ('HH:MM') y duración según el tipo de lugar.
  estimate: string | null
  autoStayMin: number
  // Horario que se usa si no se pone uno a mano (el de la guía o el de Google) para ese día.
  official: { bands: DayBand[]; always: boolean; source: string } | null
  days: Day[]
  onClose: () => void
  onPatch: (patch: StopPatch) => void
  onMoveDay: (dayId: string) => void
  onDelete: () => void
  // Se puede dejar solo como punto de guía (sin parada).
  canBeVia?: boolean
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const hasTime = stop.pinned
  // Al fijar una hora se parte de la calculada, que suele estar cerca de la buena.
  const base = hasTime ? stop.time : estimate ?? '09:00'
  const [h, setH] = useState(Number(base.slice(0, 2)))
  const [m, setM] = useState(Number(base.slice(3, 5)))
  const [dur, setDur] = useState<number | null>(stop.durationMin)
  const [timed, setTimed] = useState(hasTime)
  const [notes, setNotes] = useState(stop.notes ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Horario de visita a mano: abre y cierra, en minutos desde medianoche.
  const hadHours = stop.openMin != null && stop.closeMin != null
  const [ownHours, setOwnHours] = useState(hadHours)
  const [openMin, setOpenMin] = useState(stop.openMin ?? 9 * 60)
  const [closeMin, setCloseMin] = useState(Math.min(stop.closeMin ?? 17 * 60, 1435))
  const [edge, setEdge] = useState<'open' | 'close'>('close')
  const hoursValid = openMin < closeMin
  const hoursChanged = ownHours !== hadHours || (ownHours && (openMin !== stop.openMin || closeMin !== stop.closeMin))

  const time = `${pad2(h)}:${pad2(m)}`
  // Rato previsto en el lugar, para dibujarlo sobre el horario; sigue lo que se va tocando.
  const startMin = timed ? h * 60 + m : estimate ? Number(estimate.slice(0, 2)) * 60 + Number(estimate.slice(3, 5)) : null
  const visit = startMin == null ? null : { startMin, endMin: startMin + (dur ?? autoStayMin) }
  const timeChanged = timed !== hasTime || (timed && time !== stop.time)
  const notesChanged = notes.trim() !== (stop.notes ?? '').trim()
  const durChanged = dur !== stop.durationMin
  const dirty = timeChanged || notesChanged || durChanged || (hoursChanged && (!ownHours || hoursValid))

  const save = () => {
    const patch: StopPatch = {}
    if (timeChanged) patch.start_time = timed ? `${time}:00` : null
    if (durChanged) { patch.duration_min = dur; patch.duration_source = dur == null ? null : 'manual' }
    if (hoursChanged && (!ownHours || hoursValid)) {
      patch.visit_open_min = ownHours ? openMin : null
      patch.visit_close_min = ownHours ? closeMin : null
    }
    if (notesChanged) patch.notes = notes.trim() === '' ? null : notes.trim()
    if (dirty) onPatch(patch)
    onClose()
  }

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
              {label('HORA')}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {([[false, 'CALCULADA'], [true, 'FIJA']] as const).map(([value, text]) => (
                  <Pressable key={text} accessibilityRole="radio" accessibilityState={{ selected: timed === value }} onPress={() => setTimed(value)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: timed === value ? t.accent : t.panel }}>
                    <Text style={{ fontFamily: font.mono600, fontSize: 12, color: timed === value ? t.onAccent : t.fg, letterSpacing: 0.72 }}>{text}</Text>
                  </Pressable>
                ))}
              </View>
              {timed ? (
                <TimeGrid h={h} m={m} onChange={(nh, nm) => { setH(nh); setM(nm) }} />
              ) : (
                <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>
                  {estimate ? `Ahora cae hacia las ${estimate}. ` : ''}Se recoloca sola según la hora de salida del día, lo que duran las paradas anteriores y los traslados.
                </Text>
              )}
            </View>

            <View style={{ gap: 10 }}>
              {label('CUÁNTO TIEMPO ESTARÁS')}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {[null, 15, 30, 45, 60, 90, 120, 180, 240].map(v => {
                  const on = dur === v
                  return (
                    <Pressable key={v ?? 'auto'} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setDur(v)} style={{ height: 44, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: on ? t.accent : t.panel }}>
                      <Text style={{ fontFamily: font.mono600, fontSize: 12, color: on ? t.onAccent : t.fg, letterSpacing: 0.6 }}>{v == null ? `AUTO · ${stayLabel(autoStayMin)}` : stayLabel(v)}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>

            <View style={{ gap: 10 }}>
              {label('HORARIO DE VISITA')}
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {([[false, 'OFICIAL'], [true, 'A MANO']] as const).map(([value, text]) => (
                  <Pressable key={text} accessibilityRole="radio" accessibilityState={{ selected: ownHours === value }} onPress={() => setOwnHours(value)} style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: ownHours === value ? t.accent : t.panel }}>
                    <Text style={{ fontFamily: font.mono600, fontSize: 12, color: ownHours === value ? t.onAccent : t.fg, letterSpacing: 0.72 }}>{text}</Text>
                  </Pressable>
                ))}
              </View>
              {ownHours ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {([['open', 'ABRE', openMin], ['close', 'CIERRA', closeMin]] as const).map(([which, text, value]) => (
                      <Pressable key={which} accessibilityRole="radio" accessibilityState={{ selected: edge === which }} accessibilityLabel={`${text} a las ${pad2(Math.floor(value / 60))}:${pad2(value % 60)}. Cambiar`} onPress={() => setEdge(which)} style={{ flex: 1, height: 56, paddingHorizontal: 12, justifyContent: 'center', gap: 2, borderWidth: 1.5, borderColor: edge === which ? t.accent : t.line }}>
                        <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{text}</Text>
                        <Text style={{ fontFamily: font.mono600, fontSize: 18, color: t.fg }}>{pad2(Math.floor(value / 60))}:{pad2(value % 60)}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {hoursValid ? <HoursBar bands={[{ openMin, closeMin }]} visit={visit} source={null} headline={false} /> : null}
                  <TimeGrid
                    h={Math.floor((edge === 'open' ? openMin : closeMin) / 60)}
                    m={(edge === 'open' ? openMin : closeMin) % 60}
                    onChange={(nh, nm) => (edge === 'open' ? setOpenMin : setCloseMin)(nh * 60 + nm)}
                  />
                  <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: hoursValid ? t.body : t.warn }}>
                    {hoursValid ? 'Para lo que de verdad quieres ver: el pabellón principal, la última entrada, el último pedido. Manda sobre el horario oficial.' : 'La hora de cierre tiene que ser posterior a la de apertura.'}
                  </Text>
                </>
              ) : official ? (
                <>
                  <HoursBar bands={official.bands} always={official.always} visit={visit} source={official.source} />
                  <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.dim }}>Si no coincide con lo que quieres ver, ponlo a mano.</Text>
                </>
              ) : (
                <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 19, color: t.body }}>No hay horario publicado para este lugar. Si lo conoces, ponlo a mano.</Text>
              )}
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

            {canBeVia ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="La ruta seguirá pasando por aquí, sin parada ni tiempo"
                onPress={() => {
                  onPatch({ is_via: true, duration_min: 0, duration_source: null, start_time: null, ...(stop.endTime ? { end_time: null } : {}) })
                  onClose()
                }}
                style={{ minHeight: 50, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.line }}
              >
                <Text style={{ fontFamily: font.cond700, fontSize: 15, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.9 }}>Dejar solo como punto de guía</Text>
              </Pressable>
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
