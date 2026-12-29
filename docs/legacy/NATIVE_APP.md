# Tabi App nativa — Android + iOS

La PWA en `tabi-app-six.vercel.app` queda envuelta en un shell nativo (Capacitor) para tener GPS en background, notificaciones a pantalla bloqueada y distribución en Play Store + App Store.

---

## ⚠️ Configuración crítica de Supabase (única vez)

Para que Google OAuth funcione en el app nativa (Google bloquea OAuth dentro de WebViews — Error 403 `disallowed_useragent`), hay que añadir el deep link como redirect URL permitida:

1. Abre [Supabase Dashboard → Authentication → URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration)
2. En **Redirect URLs**, añade: `app.tabi.travel://login-callback`
3. Guarda

El flujo en nativo abre Google en el navegador del sistema (Custom Tabs en Android, Safari en iOS), Google autentica, Supabase redirige al deep link, el SO devuelve el control al app y `lib/capacitor/index.ts` intercambia el code por sesión.

---

## Iconos y splash (logo de Tabi)

El icono limpio vive en `public/tabi-icon.png` (1024×1024 transparente, usado in-app por `<TabiLogo>`). Las fuentes editables están en `design/brand/`:

- `design/brand/icon.png` — render del logo en cualquier proporción (lo recorta el script)
- `design/brand/splash.png` — render del logo para el splash (lo re-fondea el script)

Para regenerar iconos + splash en todas las densidades:

```bash
node scripts/build-app-icons.mjs     # design/brand/*.png → design/app-icons/*.png
npm run native:assets                # design/app-icons/*.png → android/ios res folders
npm run native:sync                  # copia config + JS al proyecto nativo
```

Después abre el proyecto en Android Studio y haz Build → Build APK(s).

## Modelo de arquitectura

```
┌──────────────────────────────┐
│  WebView nativo               │
│  └─ Carga tu PWA (Vercel)     │  ← HTML/CSS/JS — actualizaciones instantáneas
└──────────────────────────────┘
            ↑↓ Bridge JS
┌──────────────────────────────┐
│  Shell nativo Android/iOS     │  ← GPS background, notificaciones, splash
└──────────────────────────────┘
```

**Ventaja clave:** subes a Vercel y la app se actualiza al instante en el teléfono. Solo necesitas re-publicar a Play Store / App Store cuando agregas plugins nativos nuevos.

---

## Setup inicial (una sola vez)

### 1. Instalar dependencias

```bash
npm run native:install
```

Esto añade `@capacitor/core`, plugins (geolocation, notifications, etc.) y CLI.

### 2. Crear proyecto Android

**Requisitos:**
- Android Studio Hedgehog (2023.1.1) o superior
- JDK 17+
- Variables de entorno `ANDROID_HOME` apuntando al SDK

```bash
npm run native:add:android
npm run native:sync
npm run native:open:android
```

Android Studio abre el proyecto en `/android`. Click ▶ Run para correr en emulador o dispositivo.

### 3. Crear proyecto iOS (solo en Mac)

**Requisitos:**
- Mac con macOS Sonoma o superior
- Xcode 15+
- CocoaPods (`brew install cocoapods`)
- Cuenta Apple Developer ($99/año, para subir a App Store)

```bash
npm run native:add:ios
npm run native:sync
npm run native:open:ios
```

Xcode abre el proyecto en `/ios`. Selecciona dispositivo y click ▶.

---

## Configurar permisos para GPS en background

### Android — `android/app/src/main/AndroidManifest.xml`

Añadir entre los `<manifest>`:

```xml
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
```

### iOS — `ios/App/App/Info.plist`

```xml
<key>NSLocationWhenInUseUsageDescription</key>
<string>Tabi usa tu ubicación para mostrarte rutas y lugares cerca de ti.</string>

<key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
<string>Tabi usa tu ubicación en segundo plano para guiarte durante el trayecto.</string>

<key>UIBackgroundModes</key>
<array>
  <string>location</string>
  <string>fetch</string>
</array>
```

---

## Notificaciones de navegación (turn-by-turn)

El plugin `@capacitor/local-notifications` ya está incluido. Para disparar una notificación de "próximo giro" desde el código web:

```ts
import { LocalNotifications } from '@capacitor/local-notifications'

// Al detectar próximo giro durante navegación:
await LocalNotifications.schedule({
  notifications: [{
    id: 1,
    title: 'En 200m gira a la derecha',
    body: 'hacia Avenida Reforma',
    smallIcon: 'ic_stat_icon_config_sample',
    iconColor: '#FF6B6B',
  }],
})
```

Esta notificación aparece **incluso con la pantalla bloqueada**.

---

## Cambiar entre PWA-live y bundle local

### Modo actual: WebView apunta a Vercel
- Pro: actualizaciones instantáneas, sin re-deploy a store
- Con: requiere internet siempre

### Cambiar a bundle local (offline-first)
Cuando quieras que la app funcione sin internet:

1. En `capacitor.config.ts` cambiar:
   ```ts
   webDir: 'out',
   // Borrar la sección server.url
   ```

2. En `next.config.js` añadir:
   ```js
   output: 'export'
   ```

3. Recablear server actions a llamadas API regulares (Supabase REST)

4. Build estático:
   ```bash
   npm run build
   npm run native:sync
   ```

⚠️ Requiere refactor de auth y server actions (Supabase auth funciona client-side, pero el middleware de Next no se export).

---

## Publicar en stores

### Google Play

1. Generar keystore: `keytool -genkey -v -keystore tabi.keystore -alias tabi -keyalg RSA -keysize 2048 -validity 10000`
2. En Android Studio: Build → Generate Signed Bundle → Android App Bundle
3. Subir el `.aab` a [Play Console](https://play.google.com/console)
4. Llenar metadata (descripción, screenshots, política de privacidad)
5. Revisión: 1-7 días

### App Store

1. En Xcode: Product → Archive
2. Upload via Organizer
3. En [App Store Connect](https://appstoreconnect.apple.com): TestFlight → Submit for Review
4. Revisión: 24-72h

---

## Iconos y splash

- Coloca tu icono fuente (1024×1024) en `resources/icon.png`
- Instala `@capacitor/assets`: `npm i -D @capacitor/assets`
- Genera todas las resoluciones: `npx capacitor-assets generate`

---

## Versionado

| Versión web | Versión app | Cuándo subir a stores |
|---|---|---|
| Cualquier cambio UI/UX | Sin cambio | Auto-deploy a Vercel |
| Nuevo plugin nativo | Bump | Re-submit a store |
| Cambio de permisos | Bump | Re-submit a store |
| Bug crítico de shell | Bump | Re-submit a store |

Actualiza `version` en `capacitor.config.ts` y en `android/app/build.gradle` (`versionCode`+`versionName`) e iOS `Info.plist` cada vez que cambies código nativo.
