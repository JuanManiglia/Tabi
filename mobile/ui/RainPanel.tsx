import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { font, useTheme } from '../theme'
import { Tap } from './index'
import { formatDayDate, pad2 } from '../data/places'
import type { Day, Stop } from '../data/places'
import type { RainOption, RainPlan } from '../data/rainPlan'

// La regla va de las 7 a las 23: fuera de eso no se visita nada.
const FROM = 7 * 60
const TO = 23 * 60
const pct = (min: number) => `${((Math.max(FROM, Math.min(TO, min)) - FROM) / (TO - FROM)) * 100}%` as const
const minOf = (hm: string) => (/^\d{2}:\d{2}$/.test(hm) ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : null)

// Lluvia del día, dibujada: cuándo llueve, qué paradas caen dentro y las salidas
// que hay (cambiar el orden o cambiar el día entero), cada una con su botón.
export function RainPanel({ plan, day, stops, startOpen = false, onApplied, onPreview }: {
  plan: RainPlan
  day: Day
  stops: Stop[] // las del día, con la hora que se enseña
  startOpen?: boolean
  onApplied?: () => void
  // Ver la propuesta en el mapa antes de aplicarla.
  onPreview?: (option: RainOption) => void
}) {
  const t = useTheme()
  const [open, setOpen] = useState(startOpen)
  const wet = new Set(plan.rainyStops.map(s => s.id))
  const { replan, swapDay } = plan
  const options = (replan ? 1 : 0) + (swapDay ? 1 : 0)
  const numberOf = (id: string) => stops.findIndex(s => s.id === id) + 1
  const apply = (fn: () => void) => () => {
    fn()
    onApplied?.()
  }

  const caption = (text: string) => <Text style={{ fontFamily: font.mono600, fontSize: 10, color: t.dim, letterSpacing: 1 }}>{text}</Text>
  const buttons = (text: string, onPress: () => void, option: RainOption) => (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Tap accessibilityRole="button" onPress={onPress} style={{ flex: 1.2, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent }}>
        <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 15, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.75 }}>{text}</Text>
      </Tap>
      {onPreview ? (
        <Tap accessibilityRole="button" accessibilityLabel="Ver la propuesta en el mapa, sin aplicarla" onPress={() => onPreview(option)} style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.fg }}>
          <Text numberOfLines={1} style={{ fontFamily: font.cond700, fontSize: 15, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.75 }}>Ver en el mapa</Text>
        </Tap>
      ) : null}
    </View>
  )
  const dayRow = (tag: string, number: number, date: string | null, state: string, rainy: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 40, paddingHorizontal: 10, backgroundColor: t.bg, borderLeftWidth: 3, borderLeftColor: rainy ? t.warn : t.ok }}>
      <Text style={{ width: 46, fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.8 }}>{tag}</Text>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.mono600, fontSize: 13, color: t.fg, letterSpacing: 0.5 }}>DÍA {pad2(number)}{date ? ` · ${formatDayDate(date)}` : ''}</Text>
      <Text style={{ fontFamily: font.mono600, fontSize: 11, color: rainy ? t.warn : t.ok, letterSpacing: 0.7 }}>{state}</Text>
    </View>
  )

  const count = wet.size === 1 ? '1 PARADA SE MOJA' : `${wet.size} PARADAS SE MOJAN`
  // Plegado es una sola línea: avisa sin comerse la pantalla. El detalle y las
  // salidas se abren al tocar.
  if (!open) {
    return (
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} accessibilityLabel={`${plan.label ?? 'Lluvia'}. ${count}. ${options > 0 ? 'Ver cómo evitarla' : 'Ver detalle'}`} onPress={() => setOpen(true)} style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, backgroundColor: t.panel, borderLeftWidth: 3, borderLeftColor: t.warn }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.fg, letterSpacing: 0.6 }}>{plan.label ?? 'LLUVIA'}</Text>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.mono, fontSize: 11, color: t.warn, letterSpacing: 0.6 }}>{count}{options > 0 ? ' · CÓMO EVITARLA' : ''}</Text>
        <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.fg }}>↓</Text>
      </Pressable>
    )
  }

  return (
    <View accessibilityRole="alert" style={{ backgroundColor: t.panel, borderTopWidth: 3, borderTopColor: t.warn, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 20, color: t.fg, letterSpacing: 0.4 }}>{plan.label ?? 'LLUVIA'}</Text>
        <Text numberOfLines={1} style={{ flex: 1, textAlign: 'right', fontFamily: font.mono600, fontSize: 11, color: t.warn, letterSpacing: 0.8 }}>{count}</Text>
        {startOpen ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="Plegar el aviso de lluvia" onPress={() => setOpen(false)} hitSlop={8} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
            <Text style={{ fontFamily: font.mono600, fontSize: 14, color: t.fg }}>↑</Text>
          </Pressable>
        )}
      </View>

      {/* El día de un vistazo: franja de lluvia y una marca por parada, a su hora */}
      <View accessible accessibilityLabel={`Paradas bajo la lluvia: ${plan.rainyStops.map(s => s.title).join(', ')}`}>
        <View style={{ height: 34, backgroundColor: t.bg, overflow: 'hidden' }}>
          {plan.windows.map(w => (
            <View key={w.from} style={{ position: 'absolute', top: 0, bottom: 0, left: pct(w.from * 60), width: `${((Math.min(w.to * 60, TO) - Math.max(w.from * 60, FROM)) / (TO - FROM)) * 100}%`, backgroundColor: t.warn, opacity: 0.28 }} />
          ))}
          {stops.map(s => {
            const at = minOf(s.time)
            if (at == null || s.visited) return null
            return <View key={s.id} style={{ position: 'absolute', top: 7, bottom: 7, left: pct(at), width: 5, backgroundColor: wet.has(s.id) ? t.warn : t.fg }} />
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
          {['07', '11', '15', '19', '23'].map(x => <Text key={x} style={{ fontFamily: font.mono, fontSize: 9, color: t.dim, letterSpacing: 0.5 }}>{x}</Text>)}
        </View>
      </View>

      <View style={{ gap: 4 }}>
        {plan.rainyStops.slice(0, 4).map(s => (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ width: 20, fontFamily: font.mono600, fontSize: 11, color: t.warn }}>{pad2(numberOf(s.id))}</Text>
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 15, color: t.fg, textTransform: 'uppercase' }}>{s.title}</Text>
            <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.body }}>{s.time}</Text>
          </View>
        ))}
        {plan.rainyStops.length > 4 ? <Text style={{ fontFamily: font.mono, fontSize: 11, color: t.dim }}>+{plan.rainyStops.length - 4} MÁS</Text> : null}
      </View>

      {options === 0 ? (
        <Text style={{ fontFamily: font.sans, fontSize: 13, lineHeight: 18, color: t.body }}>
          No hay un cambio que la evite sin estropear el día: no hay paradas bajo techo cerca y abiertas a esas horas con las que cruzarlas, ni otro día seco de la zona libre.
        </Text>
      ) : (
        <>
          {replan ? (
            <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.line }}>
              {caption('CAMBIAR EL ORDEN DE HOY')}
              {replan.changes.map(c => (
                <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: font.cond600, fontSize: 15, color: t.fg, textTransform: 'uppercase' }}>{c.title}</Text>
                  <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.dim, textDecorationLine: 'line-through' }}>{c.fromTime}</Text>
                  <Text style={{ fontFamily: font.mono600, fontSize: 13, color: t.fg }}>~{c.toTime}</Text>
                </View>
              ))}
              {/* Lo que cuesta en traslados: una línea, para decidir sabiendo el precio */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, backgroundColor: replan.extraKm > 0.3 ? t.warn : t.ok }} />
                <Text style={{ flex: 1, fontFamily: font.mono600, fontSize: 11, color: replan.extraKm > 0.3 ? t.warn : t.body, letterSpacing: 0.7 }}>
                  {Math.abs(replan.extraKm) <= 0.3 ? 'MISMOS TRASLADOS QUE AHORA'
                    : `TRASLADOS: ${replan.extraKm > 0 ? '+' : '−'}${Math.abs(replan.extraKm).toFixed(1).replace('.', ',')} KM EN LÍNEA RECTA`}
                </Text>
              </View>
              {replan.stillWet.length + replan.fixedWet.length + replan.farWet.length > 0 ? (
                <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.body }}>
                  {[
                    replan.stillWet.length > 0 ? (replan.stillWet.length === 1 ? 'Una parada sigue bajo la lluvia: no hay hueco bajo techo que encaje con su horario.' : `${replan.stillWet.length} paradas siguen bajo la lluvia: no hay huecos bajo techo que encajen con su horario.`) : null,
                    replan.farWet.length > 0 ? (replan.farWet.length === 1 ? 'Una se queda donde está: cruzarla obligaba a ir y volver de otra zona.' : `${replan.farWet.length} se quedan donde están: cruzarlas obligaba a ir y volver de otra zona.`) : null,
                    replan.fixedWet.length > 0 ? (replan.fixedWet.length === 1 ? 'Una con entrada, reserva u hora fija no se mueve.' : `${replan.fixedWet.length} con entrada, reserva u hora fija no se mueven.`) : null,
                  ].filter(Boolean).join(' ')}
                </Text>
              ) : null}
              {buttons('Cambiar el orden', apply(plan.applyReplan), 'replan')}
            </View>
          ) : null}

          {swapDay ? (
            <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.line }}>
              {caption('CAMBIAR EL DÍA ENTERO')}
              <View style={{ gap: 2 }}>
                {dayRow('ESTE', day.number, day.date, plan.label ?? 'LLUVIA', true)}
                <Text style={{ alignSelf: 'center', fontFamily: font.mono600, fontSize: 13, color: t.dim, lineHeight: 15 }}>⇅</Text>
                {dayRow('POR', swapDay.number, swapDay.date, 'SECO', false)}
              </View>
              <Text style={{ fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: t.body }}>
                Misma zona. Las paradas cambian de día; las fechas no se mueven.
                {swapDay.outdoor > 0 ? (swapDay.outdoor === 1 ? ' Una parada de ese día es al aire libre y pasaría a la lluvia.' : ` ${swapDay.outdoor} paradas de ese día son al aire libre y pasarían a la lluvia.`) : ''}
              </Text>
              {buttons('Cambiar los días', apply(plan.applySwap), 'swap')}
            </View>
          ) : null}
        </>
      )}
    </View>
  )
}

// Aviso de lo último aplicado, con vuelta atrás. Se queda hasta que se cierra.
export function RainUndoBar({ plan }: { plan: RainPlan }) {
  const t = useTheme()
  if (!plan.undo) return null
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.fg }}>
      <Text numberOfLines={1} style={{ flex: 1, paddingLeft: 12, fontFamily: font.mono600, fontSize: 11, color: t.bg, letterSpacing: 0.7 }}>{plan.undo.text}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Deshacer el cambio" onPress={plan.undoLast} style={{ height: 44, paddingHorizontal: 12, justifyContent: 'center' }}>
        <Text style={{ fontFamily: font.cond700, fontSize: 14, color: t.bg, textTransform: 'uppercase', letterSpacing: 0.8, textDecorationLine: 'underline' }}>Deshacer</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el aviso" onPress={plan.dismissUndo} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: font.mono600, fontSize: 16, color: t.bg }}>×</Text>
      </Pressable>
    </View>
  )
}
