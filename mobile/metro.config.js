// Metro para la app Expo. El motor TypeScript puro vive en la RAÍZ del repo
// (lib/trips, lib/currency) y se importa con el alias `@/` (= raíz del repo),
// igual que en la web — sin copiar archivos.
const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const repoRoot = path.resolve(projectRoot, '..')

const config = getDefaultConfig(projectRoot)

// Vigila la raíz del repo para poder importar el motor desde allí.
config.watchFolders = [...(config.watchFolders ?? []), repoRoot]

// Los paquetes se resuelven desde mobile/node_modules. Un archivo de la raíz
// (p. ej. lib/context/CurrencyContext.tsx) no debe encontrar el node_modules de
// la web (React 18, next, lucide…): se bloquea abajo, así no se duplica React y,
// si el motor arrastra algo que mobile no tiene, falla en voz alta.
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')]

// Nunca empaquetar la web: su node_modules ni su build.
const escapeRe = (p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const under = (dir) => new RegExp('^' + escapeRe(dir) + '[\\\\/].*')
config.resolver.blockList = [
  under(path.join(repoRoot, 'node_modules')),
  under(path.join(repoRoot, '.next')),
]

module.exports = config
