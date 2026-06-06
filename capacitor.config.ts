// Capacitor types are added by `npm run native:install` — until then the
// CapacitorConfig import is unresolvable, so we inline the minimal shape we
// actually use here.
type CapacitorConfig = {
  appId: string
  appName: string
  webDir: string
  server?: { url?: string; cleartext?: boolean; androidScheme?: string }
  plugins?: Record<string, unknown>
  android?: Record<string, unknown>
  ios?: Record<string, unknown>
}

/**
 * Capacitor wraps the live PWA at https://tabi-app-six.vercel.app in a native
 * shell. Every UI update on Vercel is instantly live in the app — no app store
 * re-submission for HTML/CSS/JS changes.
 *
 * Native plugins (geolocation, local notifications, splash, status bar) talk
 * back to the WebView via the `window.Capacitor` bridge, so the existing PWA
 * code keeps working in the browser and the app gets background GPS + lock
 * screen notifications on top.
 *
 * If you ever want offline-first instead of "thin client", switch `server.url`
 * to `webDir: 'out'` and add `output: 'export'` to next.config.js (requires
 * removing server-only paths first — Supabase auth + server actions don't
 * static-export).
 */
const config: CapacitorConfig = {
  appId: 'app.tabi.travel',
  appName: 'Tabi',
  webDir: 'out',
  server: {
    url: 'https://tabi-app-six.vercel.app',
    cleartext: false,
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: '#181614',
      androidSplashResourceName: 'splash',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0F0D0B',
    },
    Geolocation: {
      // Permissions are requested on first use through the JS API.
      // Background location requires extra Android Manifest + iOS plist
      // entries documented in NATIVE_APP.md.
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#FF6B6B',
      sound: 'beep.wav',
    },
  },
  android: {
    backgroundColor: '#0F0D0B',
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#0F0D0B',
    preferredContentMode: 'mobile',
  },
}

export default config
