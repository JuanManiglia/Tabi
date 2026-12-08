// Amplía app.json con lo que depende del entorno de compilación.
// La clave de Google Maps para Android llega por variable de entorno (EAS); sin
// ella la app compila igual, pero el mapa nativo no puede mostrarse.
module.exports = ({ config }) => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_KEY
  return {
    ...config,
    android: {
      ...config.android,
      ...(mapsKey ? { config: { ...(config.android?.config ?? {}), googleMaps: { apiKey: mapsKey } } } : {}),
    },
  }
}
