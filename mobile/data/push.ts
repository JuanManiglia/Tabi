import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import { isRunningInExpoGo } from 'expo'
import Constants from 'expo-constants'
import type * as NotificationsModule from 'expo-notifications'
import { supabase } from './supabase'

// Avisos push del grupo (modo guía). El token de Expo de este móvil se guarda en
// el servidor con la RPC register_push_token (migración 049); /api/live-notify
// lo usa para avisar cuando el guía marca una parada o cambia el plan.

const TOKEN_KEY = 'tabi.push.token.v1'

export type PushOpen = { tripId: string; stopId?: string }

// En Expo Go de Android el módulo falla al cargarse, así que ahí ni se toca.
// (En este SDK executionEnvironment no distingue Expo Go; se comprueba como en auth.ts.)
const inExpoGo = (): boolean =>
  Constants.executionEnvironment === 'storeClient' || isRunningInExpoGo() || Constants.expoGoConfig != null

// Carga protegida, como secureStorage: un APK antiguo que recibe este código por
// actualización en caliente no trae el módulo nativo y no debe romper el arranque.
let cached: typeof NotificationsModule | null | undefined
function load(): typeof NotificationsModule | null {
  if (cached !== undefined) return cached
  if (inExpoGo()) return (cached = null)
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as typeof NotificationsModule
    // Con la app abierta no se muestra el aviso del sistema: la app ya enseña el suyo.
    mod.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    })
    cached = mod
  } catch (e) {
    console.warn('Avisos push no disponibles en esta compilación', e)
    cached = null
  }
  return cached
}

export async function registerPush(): Promise<void> {
  try {
    const N = load()
    if (!N || !supabase) return
    const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId
    if (!projectId) return

    // El canal debe existir antes de pedir el permiso en Android 13+.
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('grupo', {
        name: 'Grupo en vivo',
        importance: N.AndroidImportance.HIGH,
      })
    }
    let { status } = await N.getPermissionsAsync()
    if (status !== 'granted') status = (await N.requestPermissionsAsync()).status
    if (status !== 'granted') return

    const { data: token } = await N.getExpoPushTokenAsync({ projectId })
    if (!token) return
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS })
    if (error) return // migración sin aplicar o sin sesión: se reintentará en la próxima sesión
    await AsyncStorage.setItem(TOKEN_KEY, token)
  } catch { /* sin permiso, sin red o sin servicios de Google: sin avisos */ }
}

export async function unregisterPush(): Promise<void> {
  try {
    if (!load() || !supabase) return
    const token = await AsyncStorage.getItem(TOKEN_KEY)
    if (!token) return
    const { error } = await supabase.rpc('unregister_push_token', { p_token: token })
    // Sin red el token sigue en el servidor; registrarlo desde otra cuenta lo reasigna.
    if (!error) await AsyncStorage.removeItem(TOKEN_KEY)
  } catch { /* se queda guardado */ }
}

function parse(data: unknown): PushOpen | null {
  const d = data as { tripId?: unknown; stopId?: unknown } | null
  if (!d || typeof d.tripId !== 'string' || d.tripId === '') return null
  return typeof d.stopId === 'string' && d.stopId !== '' ? { tripId: d.tripId, stopId: d.stopId } : { tripId: d.tripId }
}

// Toque sobre un aviso, incluido el que abrió la app desde cerrada.
export function onPushOpen(fn: (data: PushOpen) => void): () => void {
  const N = load()
  if (!N) return () => {}
  let done = false
  const seen = new Set<string>()
  const deliver = (r: NotificationsModule.NotificationResponse | null) => {
    if (done || !r) return
    const key = `${r.notification.request.identifier}:${r.actionIdentifier}`
    if (seen.has(key)) return
    seen.add(key)
    const data = parse(r.notification.request.content.data)
    if (data) fn(data)
  }
  const sub = N.addNotificationResponseReceivedListener(deliver)
  try { deliver(N.getLastNotificationResponse()) } catch { /* sin aviso previo */ }
  return () => { done = true; sub.remove() }
}
