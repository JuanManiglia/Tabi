'use client'
import { cn } from '@/lib/utils'
import { LOCALE_COOKIE, LOCALES, type Locale } from '@/lib/i18n'

// Conmutador ES/EN: guarda la preferencia en cookie y recarga para que el
// servidor re-renderice todo en el idioma elegido (sin estado duplicado).
export function LangSwitcher({ locale }: { locale: Locale }) {
  const choose = (l: Locale) => {
    if (l === locale) return
    document.cookie = `${LOCALE_COOKIE}=${l};path=/;max-age=31536000;samesite=lax`
    window.location.reload()
  }

  return (
    <div className="flex items-center rounded-full border border-ink/[0.08] p-0.5">
      {LOCALES.map(l => (
        <button
          key={l}
          onClick={() => choose(l)}
          aria-pressed={l === locale}
          className={cn(
            'px-2 py-0.5 rounded-full text-[11px] font-bold uppercase transition-colors',
            l === locale ? 'bg-ink text-surface' : 'text-ink-faint hover:text-ink',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
