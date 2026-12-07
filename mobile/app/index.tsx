import { View } from 'react-native'
import { Redirect } from 'expo-router'
import { useTheme } from '../theme'
import { useSession } from '../data/auth'

// Puerta de entrada: decide a dónde ir según haya sesión.
export default function Gate() {
  const t = useTheme()
  const { session, loading } = useSession()
  if (loading) return <View style={{ flex: 1, backgroundColor: t.bg }} />
  return <Redirect href={session ? '/viajes' : '/login'} />
}
