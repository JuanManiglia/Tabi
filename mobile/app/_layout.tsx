import { useEffect } from 'react'
import { Stack, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useFonts, IBMPlexMono_400Regular, IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono'
import { IBMPlexSansCondensed_600SemiBold, IBMPlexSansCondensed_700Bold } from '@expo-google-fonts/ibm-plex-sans-condensed'
import { IBMPlexSans_400Regular } from '@expo-google-fonts/ibm-plex-sans'
import { useTheme } from '../theme'
import { installDemo } from '../data/demo'
import { installDraft } from '../data/draft'
import { installRemote } from '../data/remote'
import { onPushOpen } from '../data/push'

SplashScreen.preventAutoHideAsync()
installDemo()
installDraft()
installRemote()

export default function RootLayout() {
  const t = useTheme()
  const [loaded, error] = useFonts({
    IBMPlexMono_400Regular, IBMPlexMono_500Medium, IBMPlexMono_600SemiBold,
    IBMPlexSansCondensed_600SemiBold, IBMPlexSansCondensed_700Bold,
    IBMPlexSans_400Regular,
  })

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync()
  }, [loaded, error])

  // Tocar un aviso del grupo abre ese viaje (y la parada, si el aviso la trae).
  const router = useRouter()
  const ready = loaded || error != null
  useEffect(() => {
    if (!ready) return
    return onPushOpen(({ tripId, stopId }) => {
      router.push({ pathname: '/viaje/[tripId]', params: { tripId } })
      if (stopId) router.push({ pathname: '/viaje/[tripId]/lugar', params: { tripId, id: stopId } })
    })
  }, [ready, router])

  if (!loaded && !error) return null

  return (
    <SafeAreaProvider>
      <StatusBar style={t.isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg }, animation: 'fade' }} />
    </SafeAreaProvider>
  )
}
