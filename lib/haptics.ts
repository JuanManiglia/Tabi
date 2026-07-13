// Feedback háptico sutil vía la Vibration API — sin dependencias, funciona en
// Android (Chrome/WebView y por tanto la APK de Capacitor). No-op en iOS/desktop
// o si el usuario tiene la vibración desactivada. El detalle "físico" que hace
// que una acción se sienta de app cara.

function buzz(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern)
    }
  } catch { /* algunos navegadores lanzan si está bloqueada — ignorar */ }
}

/** Toque ligero: marcar visitado, votar, seleccionar. */
export const tapLight   = () => buzz(8)
/** Toque medio: guardar, confirmar, añadir. */
export const tapMedium  = () => buzz(14)
/** Éxito: completar un día, liquidar, publicar. */
export const tapSuccess = () => buzz([10, 40, 16])
