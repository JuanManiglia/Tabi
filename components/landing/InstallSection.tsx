'use client'
import { useEffect, useState } from 'react'
import { Download, Check, Share, Plus, Wifi, Zap, Bell } from 'lucide-react'
import { TabiLogo } from '@/components/brand/TabiLogo'
import { type Locale } from '@/lib/i18n'

const T = {
  es: {
    badge: 'Llévala en el bolsillo',
    heading: 'Instala Tabi en tu móvil',
    sub: 'Añádela a la pantalla de inicio y ábrela como una app: a pantalla completa, rápida y sin pasar por la tienda. Pesa casi nada.',
    installed: 'Ya tienes Tabi instalada',
    installCta: 'Instalar app',
    iosTitle: 'En iPhone / iPad (Safari):',
    iosTap: 'Pulsa',
    iosShare: 'Compartir',
    iosAdd: 'Añadir a pantalla de inicio',
    openCta: 'Abrir Tabi',
    hintPrefix: 'Ábrela en tu móvil y, desde el menú del navegador, elige ',
    hintInstall: '«Instalar app»',
    hintOr: ' o ',
    hintAdd: '«Añadir a pantalla de inicio»',
    perkFast: 'Carga al instante',
    perkOffline: 'Funciona offline',
    perkFullscreen: 'Pantalla completa',
    phoneTagline: 'Planifica viajes con tu gente',
    phoneOpen: 'Abrir',
  },
  en: {
    badge: 'Keep it in your pocket',
    heading: 'Install Tabi on your phone',
    sub: 'Add it to your home screen and open it like an app: full screen, fast, and no app store needed. It weighs almost nothing.',
    installed: 'Tabi is already installed',
    installCta: 'Install app',
    iosTitle: 'On iPhone / iPad (Safari):',
    iosTap: 'Tap',
    iosShare: 'Share',
    iosAdd: 'Add to Home Screen',
    openCta: 'Open Tabi',
    hintPrefix: 'Open it on your phone and, from the browser menu, choose ',
    hintInstall: '“Install app”',
    hintOr: ' or ',
    hintAdd: '“Add to Home Screen”',
    perkFast: 'Loads instantly',
    perkOffline: 'Works offline',
    perkFullscreen: 'Full screen',
    phoneTagline: 'Plan trips with your people',
    phoneOpen: 'Open',
  },
} as const

// Minimal shape of the (non-standard) beforeinstallprompt event.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallSection({ locale = 'es' }: { locale?: Locale }) {
  const [deferred, setDeferred]   = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [isIOS, setIsIOS]         = useState(false)
  const t = T[locale]

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    if (standalone) setInstalled(true)

    const ua = window.navigator.userAgent
    setIsIOS(/iphone|ipad|ipod/i.test(ua) && !/crios|fxios/i.test(ua)) // iOS Safari

    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BeforeInstallPromptEvent) }
    const onInstalled = () => { setInstalled(true); setDeferred(null) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    if (outcome === 'accepted') setInstalled(true)
    setDeferred(null)
  }

  return (
    <section id="instalar" className="py-20 md:py-28 bg-surface-subtle border-y border-ink/[0.05]">
      <div className="max-w-5xl mx-auto px-4 md:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">

          {/* Copy + action */}
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-400/10 text-brand-500 text-xs font-semibold">
              <Download size={12} /> {t.badge}
            </div>
            <h2 className="font-display text-display-lg md:text-display-xl text-ink font-bold leading-tight">
              {t.heading}
            </h2>
            <p className="text-ink-muted text-lg leading-relaxed max-w-md">
              {t.sub}
            </p>

            {/* Action — adapts to the platform */}
            {installed ? (
              <div className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 font-semibold">
                <Check size={18} /> {t.installed}
              </div>
            ) : deferred ? (
              <button
                onClick={install}
                className="inline-flex items-center gap-2 bg-brand-400 hover:bg-brand-500 active:scale-[0.97] text-white font-semibold px-6 py-3.5 rounded-2xl text-base transition-[background-color,transform] duration-150 shadow-floating"
              >
                <Download size={18} /> {t.installCta}
              </button>
            ) : isIOS ? (
              <div className="space-y-2.5 rounded-2xl border border-ink/[0.08] bg-surface p-4 max-w-sm">
                <p className="text-sm font-semibold text-ink">{t.iosTitle}</p>
                <ol className="space-y-2 text-[13.5px] text-ink-muted">
                  <li className="flex items-center gap-2">
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-50 text-brand-500 text-[11px] font-bold flex items-center justify-center">1</span>
                    {t.iosTap} <Share size={14} className="inline text-brand-400" /> <span className="font-medium text-ink">{t.iosShare}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-brand-50 text-brand-500 text-[11px] font-bold flex items-center justify-center">2</span>
                    <span className="font-medium text-ink">{t.iosAdd}</span> <Plus size={14} className="inline text-brand-400" />
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                <a
                  href="/login"
                  className="inline-flex items-center gap-2 bg-brand-400 hover:bg-brand-500 active:scale-[0.97] text-white font-semibold px-6 py-3.5 rounded-2xl text-base transition-[background-color,transform] duration-150 shadow-floating"
                >
                  {t.openCta} <span aria-hidden>→</span>
                </a>
                <p className="text-xs text-ink-faint max-w-xs">
                  {t.hintPrefix}<span className="font-medium text-ink-muted">{t.hintInstall}</span>{t.hintOr}<span className="font-medium text-ink-muted">{t.hintAdd}</span>.
                </p>
              </div>
            )}

            {/* Perks */}
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
              {[
                { icon: Zap,  label: t.perkFast },
                { icon: Wifi, label: t.perkOffline },
                { icon: Bell, label: t.perkFullscreen },
              ].map(({ icon: Icon, label }) => (
                <span key={label} className="flex items-center gap-1.5 text-[12px] text-ink-faint font-medium">
                  <Icon size={13} className="text-brand-400" strokeWidth={2} /> {label}
                </span>
              ))}
            </div>
          </div>

          {/* Visual — phone with the app icon */}
          <div className="flex justify-center">
            <div className="relative w-[230px] h-[460px] rounded-[2.4rem] bg-ink/90 p-2.5 shadow-hero">
              <div className="w-full h-full rounded-[2rem] bg-gradient-to-b from-brand-50 to-surface flex flex-col items-center justify-center gap-5 overflow-hidden">
                <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-20 h-5 bg-ink/90 rounded-b-2xl" />
                <TabiLogo variant="icon" size={92} className="rounded-[1.4rem] shadow-card" />
                <div className="text-center">
                  <p className="font-display text-2xl font-bold text-ink lowercase">tabi<span className="text-brand-400">.</span></p>
                  <p className="text-[11px] text-ink-muted mt-1">{t.phoneTagline}</p>
                </div>
                <div className="absolute bottom-6 inset-x-6 h-9 rounded-xl bg-brand-400 flex items-center justify-center text-white text-[12px] font-semibold">
                  {t.phoneOpen}
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  )
}
