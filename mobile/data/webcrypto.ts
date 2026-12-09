import type * as ExpoCryptoModule from 'expo-crypto'

// Supabase firma el acceso (PKCE) con SHA-256 solo si existe la API WebCrypto;
// sin ella baja al método "plain", más débil. React Native no la trae, así que
// se aporta lo justo: números aleatorios seguros y el resumen SHA-256.
// Debe importarse antes de crear el cliente de Supabase.

type CryptoLike = {
  getRandomValues?: typeof ExpoCryptoModule.getRandomValues
  subtle?: { digest: (algorithm: string | { name: string }, data: BufferSource) => Promise<ArrayBuffer> }
}

function install() {
  // Carga protegida: en Expo Go el módulo nativo a veces no está tras recargar
  // sin cerrar la app, y eso no debe tumbar el arranque.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ExpoCrypto = require('expo-crypto') as typeof ExpoCryptoModule
  const host = globalThis as unknown as { crypto?: CryptoLike }
  const target: CryptoLike = host.crypto ?? {}

  if (typeof target.getRandomValues !== 'function') target.getRandomValues = ExpoCrypto.getRandomValues

  if (typeof target.subtle?.digest !== 'function') {
    target.subtle = {
      digest: (algorithm, data) => {
        const name = (typeof algorithm === 'string' ? algorithm : algorithm.name).toUpperCase()
        if (name !== 'SHA-256') return Promise.reject(new Error(`Algoritmo no disponible: ${name}`))
        return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, data)
      },
    }
  }

  if (!host.crypto) host.crypto = target
}

// Sin módulo nativo, o si el entorno no deja ampliar `crypto`, se sigue con el
// método que hubiera.
try { install() } catch (e) { console.warn('WebCrypto no instalado', e) }
