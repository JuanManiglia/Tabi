import 'server-only'
import { cookies, headers } from 'next/headers'
import { type Locale, LOCALE_COOKIE } from './i18n'

/** Cookie del switcher si existe; si no, Accept-Language (es → es, resto → en). */
export function resolveLocale(): Locale {
  const saved = cookies().get(LOCALE_COOKIE)?.value
  if (saved === 'es' || saved === 'en') return saved
  const acceptLanguage = headers().get('accept-language') ?? ''
  return /(^|[\s,;])es\b/i.test(acceptLanguage) ? 'es' : 'en'
}
