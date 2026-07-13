'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { TabiLoader } from '@/components/brand/TabiLoader'
import { isNativeApp } from '@/lib/capacitor'

/**
 * Cold-start intro for the native app. Shows once per session: the Capacitor
 * splash hands off to this React overlay so the icon stays visible while the
 * WebView hydrates, then fades to reveal the underlying page (usually /login
 * or /trips). On the web build this is a no-op.
 *
 * The "once per session" guard uses sessionStorage so route changes inside
 * the WebView don't re-trigger the intro on every page mount.
 */
export function NativeIntro() {
  const [phase, setPhase] = useState<'hidden' | 'visible' | 'leaving'>('hidden')
  const pathname = usePathname()

  useEffect(() => {
    if (!isNativeApp()) return
    // /launch ya es la intro de marca (misma maleta). No la repetimos aquí.
    if (pathname?.startsWith('/launch')) return
    try {
      if (sessionStorage.getItem('tabi-intro-shown') === '1') return
      sessionStorage.setItem('tabi-intro-shown', '1')
    } catch { /* private mode — show anyway */ }

    setPhase('visible')
    // ~2,2 s con la maleta visible (da tiempo a un rebote completo) + fundido.
    const leaveAt = setTimeout(() => setPhase('leaving'), 2200)
    const doneAt  = setTimeout(() => setPhase('hidden'),  2800)
    return () => { clearTimeout(leaveAt); clearTimeout(doneAt) }
  }, [pathname])

  return (
    <AnimatePresence>
      {phase !== 'hidden' && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: phase === 'leaving' ? 0 : 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0F0D0B]"
          style={{
            paddingTop:    'var(--tabi-safe-top)',
            paddingBottom: 'var(--tabi-safe-bottom)',
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0,  scale: 1 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-5"
          >
            <TabiLoader size={128} />
            <motion.span
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1], delay: 0.25 }}
              className="font-display text-3xl tracking-tight text-[#F2EDE9] lowercase"
            >
              tabi
            </motion.span>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="absolute bottom-12 flex items-center gap-2"
          >
            <div className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B] animate-pulse" />
            <span className="text-[12px] text-[#A89E94] tracking-wide">
              Planificando tu viaje…
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
