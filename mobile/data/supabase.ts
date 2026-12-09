import 'react-native-url-polyfill/auto'
import './webcrypto'
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AppState } from 'react-native'
import { secureStorage } from './secureStorage'

// Las EXPO_PUBLIC_* se sustituyen al empaquetar: hay que escribirlas literales.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

// Sin variables no se lanza: la pantalla de acceso avisa con FALTA CONFIGURACIÓN.
export const supabase: SupabaseClient | null = url && anon
  ? createClient(url, anon, {
      auth: {
        storage: secureStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null

// Patrón documentado para RN: el refresco automático solo corre en primer plano.
if (supabase) {
  AppState.addEventListener('change', state => {
    if (state === 'active') void supabase.auth.startAutoRefresh()
    else void supabase.auth.stopAutoRefresh()
  })
}
