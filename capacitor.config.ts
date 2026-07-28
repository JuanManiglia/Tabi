// Capacitor types are added by `npm run native:install` — until then the
// CapacitorConfig import is unresolvable, so we inline the minimal shape we
// actually use here.
type CapacitorConfig = {
  appId: string
  appName: string
  webDir: string
  server?: {
    url?: string
    cleartext?: boolean
    androidScheme?: string
    iosScheme?: string
    hostname?: string
    allowNavigation?: string[]
  }
  plugins?: Record<string, unknown>
  android?: Record<string, unknown>
  ios?: Record<string, unknown>
}

/**
 * Capacitor wraps the live PWA in a native shell. The native shell adds:
 *  - Splash screen with brand color while the WebView boots
 *  - Status bar styled to match the app instead of falling back to OS default
 *  - Edge-to-edge WebView (no browser chrome, no URL bar)
 *  - Native plugins available via lib/capacitor — see lib/capacitor/index.ts
 *
 * Every UI deploy to Vercel updates the app instantly. Only re-publish to the
 * stores when bumping plugin versions or touching the AndroidManifest / Info.plist.
 */
const config: CapacitorConfig = {
  appId: 'app.tabi.travel',
  appName: 'Tabi',
  webDir: 'out',
  server: {
    // Abre en /launch: una ruta estática mínima que pinta la maleta animada al
    // instante (sin tocar el servidor de auth) y enruta a /trips o /login en
    // cliente. Evita que el splash nativo se quede congelado 10-15s mientras
    // carga la app SSR. Ver app/launch/page.tsx.
    url: 'https://tabi-app-six.vercel.app/launch',
    cleartext: false,
    androidScheme: 'https',
    iosScheme: 'https',
    // Cookies and localStorage persist on this hostname so login survives
    // closing the app.
    hostname: 'tabi-app-six.vercel.app',
    // Whitelist outgoing navigation so external links (Google Maps, OAuth)
    // open inside the WebView when desired.
    allowNavigation: [
      'tabi-app-six.vercel.app',
      '*.supabase.co',
      'accounts.google.com',
      'maps.googleapis.com',
      'www.google.com',
    ],
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: false,
      backgroundColor: '#0F0D0B',
      androidScaleType: 'CENTER_CROP',
      showSpinner: true,
      androidSpinnerStyle: 'large',
      iosSpinnerStyle: 'large',
      spinnerColor: '#FF6B6B',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0F0D0B',
      // overlaysWebView = true → WebView paints under the status bar; combined
      // with env(safe-area-inset-top) on the app shell it looks edge-to-edge
      // like Slack / Instagram.
      overlaysWebView: true,
    },
    Keyboard: {
      // 'native' redimensionaba todo el WebView al abrir el teclado — con el
      // mapa fullscreen detrás (hasta 17 DayRouteLayer con polilíneas) el
      // repintado se atascaba (congelado del buscador, ver W1). 'body' es
      // menos agresivo: solo desplaza el <body>, no relayoutea todo el árbol.
      // Si al probar la próxima APK el jank persiste, pasar a 'none' y añadir
      // scrollIntoView() al enfocar los inputs de la parte baja que queden
      // tapados por el teclado (notas, formularios).
      resize: 'body',
      resizeOnFullScreen: true,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#FF6B6B',
    },
  },
  android: {
    backgroundColor: '#0F0D0B',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
  ios: {
    // contentInset 'never' lets the WebView paint under the notch + home indicator
    // so the app looks edge-to-edge. The web side handles safe areas via CSS env().
    contentInset: 'never',
    backgroundColor: '#0F0D0B',
    preferredContentMode: 'mobile',
    scrollEnabled: true,
    limitsNavigationsToAppBoundDomains: true,
  },
}

export default config
