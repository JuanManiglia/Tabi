import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { isRunningInExpoGo } from 'expo'
import Constants from 'expo-constants'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import type { Session } from '@supabase/supabase-js'
import { registerPush, unregisterPush } from './push'
import { supabase } from './supabase'
import { flushRealTrips, pendingRealOps } from './tripStore'
import { claimDevice, releaseDevice } from './wipe'

WebBrowser.maybeCompleteAuthSession()

type AuthState = { session: Session | null; loading: boolean }

// Almacén externo mínimo: getSession lee del almacenamiento local, así que el
// primer pintado tras un arranque en frío no espera a la red.
let state: AuthState = { session: null, loading: supabase != null }
const listeners = new Set<() => void>()

function set(next: AuthState) {
  state = next
  listeners.forEach(l => l())
}

// La sesión no se publica hasta comprobar que los datos guardados son de esa
// cuenta. Solo cuenta la última llamada: una respuesta vieja no pisa a otra nueva.
let adoptSeq = 0
function adopt(session: Session | null) {
  const seq = ++adoptSeq
  if (!session) { set({ session: null, loading: false }); return }
  if (state.session?.user.id === session.user.id) { set({ session, loading: false }); return }
  void claimDevice(session.user.id).then(() => {
    if (seq === adoptSeq) {
      set({ session, loading: false })
      void registerPush()
    }
  })
}

if (supabase) {
  supabase.auth.getSession()
    .then(({ data }) => adopt(data.session))
    .catch(() => adopt(null))
  supabase.auth.onAuthStateChange((_event, session) => adopt(session))
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

export function useSession(): AuthState {
  return useSyncExternalStore(subscribe, () => state)
}

// Dentro de Expo Go el esquema propio (tabi://) no abre nada: Expo Go solo
// atiende exp://<servidor>/--/ruta, así que ahí se construye a mano. En la app
// compilada vale tabi://auth-callback.
// Ojo: Supabase no vuelve a una dirección cuyo servidor es una IP de red local
// aunque esté permitida; para probar el acceso en Expo Go hay que arrancar el
// servidor con nombre (REACT_NATIVE_PACKAGER_HOSTNAME=<ip>.nip.io).
export function getRedirectUrl(): string {
  // En este SDK, Expo Go se declara como entorno 'bare': executionEnvironment no sirve.
  const inExpoGo = isRunningInExpoGo() || Constants.expoGoConfig != null
  if (inExpoGo) {
    const host = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost
    if (host) return `exp://${host}/--/auth-callback`
    // linkingUri en Expo Go ya es exp://<servidor>/--/
    const base = Constants.linkingUri
    if (base?.startsWith('exp')) return `${base.replace(/\/?$/, '/')}auth-callback`
  }
  return Linking.createURL('auth-callback')
}

// Los parámetros pueden venir en la query o en el fragmento.
function readParams(url: string): URLSearchParams {
  const params = new URLSearchParams()
  const hashAt = url.indexOf('#')
  const queryAt = url.indexOf('?')
  if (queryAt >= 0) new URLSearchParams(url.slice(queryAt + 1, hashAt > queryAt ? hashAt : undefined)).forEach((v, k) => params.set(k, v))
  if (hashAt >= 0) new URLSearchParams(url.slice(hashAt + 1)).forEach((v, k) => params.set(k, v))
  return params
}

// En Android, si el navegador por defecto es Brave (u otro con bloqueos), la
// vuelta a la app por enlace propio se queda colgada. Se prefiere Chrome cuando
// está instalado; si no, se deja el navegador por defecto.
async function browserOptions(): Promise<WebBrowser.AuthSessionOpenOptions> {
  if (Platform.OS !== 'android') return {}
  try {
    const { browserPackages } = await WebBrowser.getCustomTabsSupportingBrowsersAsync()
    const chrome = 'com.android.chrome'
    return browserPackages.includes(chrome) ? { browserPackage: chrome } : {}
  } catch {
    return {}
  }
}

export async function signInWithGoogle(): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!supabase) return { ok: false, reason: 'falta configuración' }
  try {
    const redirectTo = getRedirectUrl()
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    })
    if (error || !data?.url) return { ok: false, reason: error?.message ?? 'sin URL de acceso' }

    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, await browserOptions())
    if (res.type !== 'success') return { ok: false, reason: 'cancelado' }

    const params = readParams(res.url)
    const errDesc = params.get('error_description')
    if (errDesc) return { ok: false, reason: errDesc }
    const code = params.get('code')
    if (!code) return { ok: false, reason: 'respuesta sin código' }
    const { error: exErr } = await supabase.auth.exchangeCodeForSession(code)
    if (exErr) return { ok: false, reason: exErr.message }
    return { ok: true }
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) }
  }
}

// Intenta enviar lo pendiente y dice cuántos cambios se perderían al salir ahora.
export async function unsentBeforeSignOut(): Promise<number> {
  if (pendingRealOps() === 0) return 0
  await flushRealTrips()
  return pendingRealOps()
}

export async function signOut(): Promise<void> {
  // El token se da de baja con la sesión aún viva; con tope para no colgar la salida.
  await Promise.race([unregisterPush(), new Promise<void>(r => setTimeout(r, 3000))])
  // Primero se envía lo pendiente y se borra (hace falta la sesión para enviar).
  await releaseDevice()
  if (supabase) await supabase.auth.signOut()
}
