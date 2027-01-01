import AsyncStorage from '@react-native-async-storage/async-storage'
import { clearAlbum, flushAlbum } from './album'
import { clearDocs } from './docs'
import { clearLive } from './live'
import { clearTripsCache } from './remote'
import { clearRoutes } from './routes'
import { clearRealTrips } from './tripStore'
import { clearUi } from './uiState'

// Datos privados guardados en el móvil: viajes, cola de cambios, reservas y sus
// archivos. Las fichas, guías y el tiempo son públicos y se conservan.
export async function wipeLocalData(): Promise<void> {
  await clearRealTrips()
  await Promise.all([clearTripsCache(), clearDocs(), clearLive(), clearRoutes(), clearAlbum()])
  clearUi()
}

const OWNER_KEY = 'tabi.owner.v1'

// Si quien entra no es quien dejó los datos (la sesión caducó y entra otra
// cuenta), se borran antes de enseñar nada.
export async function claimDevice(userId: string): Promise<void> {
  try {
    const owner = await AsyncStorage.getItem(OWNER_KEY)
    if (owner === userId) return
    if (owner) await wipeLocalData()
    await AsyncStorage.setItem(OWNER_KEY, userId)
  } catch { /* sin almacenamiento: no hay nada que proteger */ }
}

export async function releaseDevice(): Promise<void> {
  await flushAlbum()
  await wipeLocalData()
  try { await AsyncStorage.removeItem(OWNER_KEY) } catch { /* nada guardado */ }
}
