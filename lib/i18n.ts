// i18n mínimo y sin dependencias para las superficies PÚBLICAS (landing,
// login, recap). El interior de la app sigue en español hasta que haya
// demanda real. Patrón: cada componente coloca su diccionario `{ es, en }`
// y recibe `locale` como prop desde su page (resuelto en servidor — sin
// parpadeo de hidratación).

export type Locale = 'es' | 'en'

export const LOCALES: Locale[] = ['es', 'en']

export const LOCALE_COOKIE = 'tabi-locale'
