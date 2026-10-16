// Resultado de una server action que el cliente PUEDE leer en producción.
//
// En producción Next.js sanitiza los errores lanzados por una server action: el
// cliente ve "An error occurred in the Server Components render… digest" en vez
// del mensaje real (solo en dev llega el texto). Por eso las acciones de
// guardado de coste/reserva DEVUELVEN `{ ok: false, error }` en vez de lanzar
// (D19): el mensaje de Supabase viaja como dato y el toast lo muestra tal cual.

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string }

/** Error de Supabase con su pista ya incorporada al mensaje. */
export function dbError(error: { message: string; code?: string }): Error {
  // 42703 = la columna no existe (Postgres); PGRST204 = no está en la caché de
  // esquema de PostgREST. Ambas significan "falta aplicar una migración".
  const missingColumn = error.code === '42703' || error.code === 'PGRST204'
  return new Error(missingColumn ? `${error.message}. Falta aplicar una migración en Supabase` : error.message)
}

/** Ejecuta el cuerpo de una acción y convierte cualquier lanzamiento en `{ ok: false }`. */
export async function actionResult<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message ? e.message : 'Error desconocido al guardar' }
  }
}
