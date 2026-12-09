import AsyncStorage from '@react-native-async-storage/async-storage'
import type * as SecureStoreModule from 'expo-secure-store'

// Almacén de la sesión de Supabase en el almacén cifrado del sistema (Keystore
// en Android, llavero en iOS). La sesión supera el tamaño recomendado por
// valor, así que se guarda troceada: `<clave>.n` lleva el número de trozos y
// `<clave>.<i>` cada trozo.
//
// Migración: quien ya tenía la sesión en AsyncStorage (versiones anteriores) la
// conserva; se pasa al almacén cifrado en la primera lectura y se borra de allí.
// Si el almacén cifrado falla en un dispositivo, se sigue con AsyncStorage para
// no dejar a nadie sin poder entrar.

const CHUNK = 1000

// Carga protegida, como SQLite: sin módulo nativo las llamadas fallan y cada
// operación cae a AsyncStorage.
function loadSecureStore(): typeof SecureStoreModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-secure-store') as typeof SecureStoreModule
  } catch (e) {
    console.warn('Almacén cifrado no disponible; se usa AsyncStorage', e)
    return null
  }
}
const loaded = loadSecureStore()
const unavailable = (): Promise<never> => Promise.reject(new Error('sin almacén cifrado'))
const SecureStore = {
  getItemAsync: (key: string): Promise<string | null> => (loaded ? loaded.getItemAsync(key) : unavailable()),
  setItemAsync: (key: string, value: string): Promise<void> => (loaded ? loaded.setItemAsync(key, value) : unavailable()),
  deleteItemAsync: (key: string): Promise<void> => (loaded ? loaded.deleteItemAsync(key) : unavailable()),
}

// SecureStore solo admite letras, números, ".", "-" y "_" en las claves.
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_')

async function readSecure(key: string): Promise<string | null> {
  const count = Number(await SecureStore.getItemAsync(`${key}.n`))
  if (!Number.isInteger(count) || count < 1) return null
  const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)))
  return parts.every((p): p is string => typeof p === 'string') ? parts.join('') : null
}

async function writeSecure(key: string, value: string): Promise<void> {
  const before = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0
  const count = Math.max(1, Math.ceil(value.length / CHUNK))
  for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK))
  await SecureStore.setItemAsync(`${key}.n`, String(count))
  for (let i = count; i < before; i++) await SecureStore.deleteItemAsync(`${key}.${i}`)
}

async function removeSecure(key: string): Promise<void> {
  const before = Number(await SecureStore.getItemAsync(`${key}.n`)) || 0
  await SecureStore.deleteItemAsync(`${key}.n`)
  for (let i = 0; i < before; i++) await SecureStore.deleteItemAsync(`${key}.${i}`)
}

export const secureStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    const key = safe(rawKey)
    try {
      const value = await readSecure(key)
      if (value !== null) return value
    } catch {
      return AsyncStorage.getItem(rawKey)
    }
    const legacy = await AsyncStorage.getItem(rawKey)
    if (legacy === null) return null
    try {
      await writeSecure(key, legacy)
      await AsyncStorage.removeItem(rawKey)
    } catch { /* se queda donde estaba */ }
    return legacy
  },

  async setItem(rawKey: string, value: string): Promise<void> {
    try {
      await writeSecure(safe(rawKey), value)
      await AsyncStorage.removeItem(rawKey)
    } catch {
      await AsyncStorage.setItem(rawKey, value)
    }
  },

  async removeItem(rawKey: string): Promise<void> {
    try { await removeSecure(safe(rawKey)) } catch { /* nada guardado ahí */ }
    await AsyncStorage.removeItem(rawKey)
  },
}
