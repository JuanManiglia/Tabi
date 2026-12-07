import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, useTheme } from '../theme'
import { getRedirectUrl, signInWithGoogle } from '../data/auth'
import { supabase } from '../data/supabase'
import { DEMO_TRIP_ID } from '../data/demo'

export default function Login() {
  const t = useTheme()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enter = async () => {
    setBusy(true)
    setError(null)
    const res = await signInWithGoogle()
    setBusy(false)
    if (res.ok) router.replace('/viajes')
    else if (res.reason !== 'cancelado') setError(res.reason)
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 12 }}>
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 20, gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: font.cond700, fontSize: 56, lineHeight: 58, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.56 }}>TABI</Text>
        <Text style={{ fontFamily: font.mono500, fontSize: 12, color: t.dim, letterSpacing: 0.72 }}>COMPAÑERO DE VIAJE</Text>
        <View style={{ height: 20 }} />
        {supabase ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={enter}
            style={{ height: 54, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.6 : 1 }}
          >
            <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.onAccent, textTransform: 'uppercase', letterSpacing: 0.68 }}>{busy ? 'Entrando…' : 'Entrar con Google'}</Text>
          </Pressable>
        ) : (
          <Text style={{ fontFamily: font.mono600, fontSize: 12, color: t.warn, letterSpacing: 0.48 }}>FALTA CONFIGURACIÓN</Text>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/viaje/[tripId]', params: { tripId: DEMO_TRIP_ID } })}
          style={{ height: 54, borderWidth: 1, borderColor: t.fg, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: font.cond700, fontSize: 17, color: t.fg, textTransform: 'uppercase', letterSpacing: 0.68 }}>Ver demo</Text>
        </Pressable>
        {error ? <Text style={{ fontFamily: font.mono, fontSize: 12, color: t.warn }}>{error}</Text> : null}
      </View>
      <View style={{ paddingHorizontal: 20, gap: 2 }}>
        <Text style={{ fontFamily: font.mono, fontSize: 10, color: t.dim, letterSpacing: 0.4 }}>RETORNO:</Text>
        <Text selectable style={{ fontFamily: font.mono, fontSize: 10, color: t.dim }}>{getRedirectUrl()}</Text>
      </View>
    </View>
  )
}
