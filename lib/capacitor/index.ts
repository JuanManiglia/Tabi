'use client'

/**
 * Single source of truth for "are we running inside the Capacitor native app?"
 * Imports from @capacitor/* are lazy so the web bundle keeps loading these
 * modules only when the runtime is actually native — the WebView packages
 * them already, the browser does not need them.
 */

let nativeChecked = false
let nativeCached  = false

function detectNative(): boolean {
  if (typeof window === 'undefined') return false
  // Capacitor sets `window.Capacitor` at boot in the WebView. If absent the
  // app is running in a regular browser.
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return !!cap?.isNativePlatform?.()
}

export function isNativeApp(): boolean {
  if (!nativeChecked) {
    nativeCached = detectNative()
    nativeChecked = true
  }
  return nativeCached
}

export function platform(): 'web' | 'android' | 'ios' {
  if (!isNativeApp()) return 'web'
  const cap = (window as unknown as { Capacitor?: { getPlatform?: () => string } }).Capacitor
  return (cap?.getPlatform?.() as 'android' | 'ios') ?? 'web'
}

/**
 * Once at mount time, configure the status bar + hide the splash, and start
 * listening for OAuth deep links. Safe to call from a useEffect; on web it's
 * a no-op.
 */
export async function bootNativeChrome(): Promise<void> {
  if (!isNativeApp()) return
  try {
    const [{ StatusBar, Style }, { SplashScreen }] = await Promise.all([
      import('@capacitor/status-bar'),
      import('@capacitor/splash-screen'),
    ])
    await StatusBar.setStyle({ style: Style.Dark })
    await StatusBar.setBackgroundColor({ color: '#0F0D0B' })
    await StatusBar.setOverlaysWebView({ overlay: true })
    // Give the page a moment to hydrate before tearing the splash down.
    setTimeout(() => SplashScreen.hide(), 400)
  } catch {
    // best-effort — never block app boot on chrome config
  }
  attachOAuthDeepLinkListener()
}

/**
 * Opens an OAuth provider URL in the system browser (Custom Tabs on Android,
 * SFSafariViewController on iOS). Google blocks OAuth inside WebViews with
 * Error 403 disallowed_useragent — we sidestep that by routing through the
 * platform browser, then catching the redirect back into the app via the
 * app.tabi.travel:// custom scheme. Returns true if the browser opened.
 */
export async function openOAuthNative(url: string): Promise<boolean> {
  if (!isNativeApp()) {
    if (typeof window !== 'undefined') {
      window.location.assign(url)
      return true
    }
    return false
  }
  try {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({
      url,
      windowName: '_self',
      presentationStyle: 'fullscreen',
      toolbarColor: '#0F0D0B',
    })
    return true
  } catch {
    return false
  }
}

let oauthListenerAttached = false

/**
 * Registers the App.addListener('appUrlOpen') handler that finishes the OAuth
 * round trip. The auth/callback page on the web rewrites successful logins to
 *   app.tabi.travel://login-callback#access_token=…&refresh_token=…
 * Android's intent filter (AndroidManifest) routes that scheme back into the
 * Capacitor process and this listener fires. We pull the tokens out of the
 * URL fragment, hand them to Supabase, close the Custom Tabs window, and
 * navigate the WebView to /trips so the user lands where they expect.
 */
async function attachOAuthDeepLinkListener(): Promise<void> {
  if (oauthListenerAttached) return
  oauthListenerAttached = true
  try {
    const [{ App }, { Browser }, { createClient }] = await Promise.all([
      import('@capacitor/app'),
      import('@capacitor/browser'),
      import('@/lib/supabase/client'),
    ])
    App.addListener('appUrlOpen', async ({ url }) => {
      // App Link https verificado (invitación /invite/token, share, QR):
      // Android abre la APK con la URL completa — navegamos el WebView a esa
      // ruta y listo. El flujo OAuth (scheme propio) sigue más abajo.
      if (url.startsWith('https://tabi-app-six.vercel.app/')) {
        const path = url.slice('https://tabi-app-six.vercel.app'.length)
        if (typeof window !== 'undefined' && path) window.location.assign(path)
        return
      }
      if (!url.startsWith('app.tabi.travel://')) return
      const supabase = createClient()

      // PKCE flow: Supabase sends ?code=… in the query string. The client
      // exchanges it for a session and stores it in localStorage.
      const queryIdx = url.indexOf('?')
      const hashIdx  = url.indexOf('#')
      let signedIn   = false

      if (queryIdx !== -1) {
        const qs   = hashIdx > queryIdx ? url.slice(queryIdx + 1, hashIdx) : url.slice(queryIdx + 1)
        const code = new URLSearchParams(qs).get('code')
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code)
          if (!error) signedIn = true
        }
      }

      // Implicit flow: tokens land in the URL fragment.
      if (!signedIn && hashIdx !== -1) {
        const hashParams    = new URLSearchParams(url.slice(hashIdx + 1))
        const access_token  = hashParams.get('access_token')
        const refresh_token = hashParams.get('refresh_token')
        if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({ access_token, refresh_token })
          if (!error) signedIn = true
        }
      }

      try { await Browser.close() } catch { /* already closed */ }

      if (typeof window !== 'undefined') {
        // Drop the user on /trips — the (app) layout redirects to /login if
        // the session never actually landed.
        window.location.replace(signedIn ? '/trips' : '/login?error=oauth_failed')
      }
    })
  } catch {
    // Plugins not installed yet — the dynamic imports fail silently. The
    // npm run native:install script wires them up.
  }
}

/**
 * Native-first geolocation. Falls back to the browser API on web.
 * Returns null on permission denial / no GPS.
 */
export async function getCurrentPositionNative(): Promise<{ lat: number; lng: number } | null> {
  if (isNativeApp()) {
    try {
      const { Geolocation } = await import('@capacitor/geolocation')
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10_000,
      })
      return { lat: pos.coords.latitude, lng: pos.coords.longitude }
    } catch {
      return null
    }
  }
  return new Promise(resolve => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null); return
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  })
}

/**
 * Native-first watchPosition. Calls cb on each update; returns a function to
 * stop watching. Falls back to navigator.geolocation on web.
 */
export function watchPositionNative(cb: (p: { lat: number; lng: number }) => void): () => void {
  if (isNativeApp()) {
    let watchId: string | null = null
    let cancelled = false
    ;(async () => {
      const { Geolocation } = await import('@capacitor/geolocation')
      const id = await Geolocation.watchPosition(
        { enableHighAccuracy: true },
        (pos, _err) => {
          if (cancelled || !pos) return
          cb({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        },
      )
      if (cancelled) {
        await Geolocation.clearWatch({ id })
      } else {
        watchId = id
      }
    })()
    return () => {
      cancelled = true
      if (watchId) {
        import('@capacitor/geolocation').then(({ Geolocation }) =>
          Geolocation.clearWatch({ id: watchId! })
        )
      }
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return () => {}
  const id = navigator.geolocation.watchPosition(
    pos => cb({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => {},
    { enableHighAccuracy: true, maximumAge: 15_000, timeout: 10_000 },
  )
  return () => navigator.geolocation.clearWatch(id)
}

/**
 * Native share sheet on iOS/Android, falls back to Web Share API or copies to
 * clipboard. Returns true if the share happened.
 */
export async function shareNative(text: string, url?: string): Promise<boolean> {
  if (isNativeApp()) {
    try {
      const { Share } = await import('@capacitor/share')
      await Share.share({ text, url, dialogTitle: 'Compartir' })
      return true
    } catch {
      return false
    }
  }
  if (typeof navigator !== 'undefined' && (navigator as Navigator & { share?: (data: ShareData) => Promise<void> }).share) {
    try {
      await (navigator as Navigator & { share: (data: ShareData) => Promise<void> }).share({ text, url })
      return true
    } catch { return false }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText([text, url].filter(Boolean).join(' '))
    return true
  }
  return false
}

/**
 * Ronda R (R2) — comprueba/pide el permiso de notificaciones DE FRENTE (no
 * esperando al primer aviso, que es lo que hace notifyNative por dentro) —
 * para el toggle "Avisos": si el usuario lo enciende y el permiso queda
 * denegado, el toggle debe volver a off con un aviso claro, no quedarse
 * encendido en falso esperando un aviso que nunca llegará. true en web
 * (sin concepto de permiso de Capacitor — ahí los avisos degradan a toast).
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return true
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display === 'granted') return true
    const ask = await LocalNotifications.requestPermissions()
    return ask.display === 'granted'
  } catch {
    return false
  }
}

/**
 * Local notification — appears on lock screen, no server required.
 * Use for turn-by-turn alerts when navigating an itinerario, o avisos del
 * día (Ronda R, R2).
 */
export async function notifyNative(opts: { id?: number; title: string; body: string }): Promise<void> {
  if (!isNativeApp()) return
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') {
      const ask = await LocalNotifications.requestPermissions()
      if (ask.display !== 'granted') return
    }
    await LocalNotifications.schedule({
      notifications: [{
        id:    opts.id ?? Math.floor(Math.random() * 1_000_000),
        title: opts.title,
        body:  opts.body,
        smallIcon: 'ic_stat_icon_config_sample',
        iconColor: '#FF6B6B',
      }],
    })
  } catch {
    // best-effort
  }
}
