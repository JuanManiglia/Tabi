import { Text, View } from 'react-native'
import { font, useTheme } from '../theme'
import { useSession } from '../data/auth'
import { memberName, useTripLive } from '../data/live'

// Quién guía al grupo, en pequeño, para las pantallas que no son Hoy (mapa y
// ficha). Solo informa: seguir o dejar de guiar se hace en Hoy. No pinta nada
// si se viaja solo o nadie guía.
export function GuideChip({ tripId, enabled }: { tripId: string; enabled: boolean }) {
  const t = useTheme()
  const { session } = useSession()
  const live = useTripLive(tripId, enabled)
  if (!enabled || live.members.length < 2 || !live.guideId) return null

  const mine = live.guideId === (session?.user.id ?? null)
  const name = (memberName(live.members, live.guideId) ?? 'ALGUIEN').toUpperCase()
  const text = mine ? 'ESTÁS GUIANDO' : live.following ? `SIGUES A ${name}` : `GUÍA: ${name}`
  const strong = mine || live.following
  return (
    <View
      accessible
      accessibilityLabel={mine ? 'Estás guiando al grupo' : live.following ? `Sigues a ${name}, que guía al grupo` : `${name} guía al grupo; tú vas a tu aire`}
      style={{ height: 28, maxWidth: 220, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: strong ? t.accent : t.bg, borderWidth: 1, borderColor: strong ? t.accent : t.line }}
    >
      <Text numberOfLines={1} style={{ fontFamily: font.mono600, fontSize: 10, color: strong ? t.onAccent : t.fg, letterSpacing: 0.8 }}>{text}</Text>
    </View>
  )
}
