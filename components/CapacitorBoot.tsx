'use client'

import { useEffect } from 'react'
import { bootNativeChrome, isNativeApp } from '@/lib/capacitor'

/**
 * Mounted once at the root layout. On the web it's a no-op. Inside the
 * Capacitor WebView it:
 *  - Tags <html> with .tabi-native so the safe-area CSS kicks in
 *  - Configures the status bar (dark style, brand background, overlay)
 *  - Hides the splash screen after first paint
 */
export function CapacitorBoot() {
  useEffect(() => {
    if (!isNativeApp()) return
    document.documentElement.classList.add('tabi-native')
    bootNativeChrome()
  }, [])

  return null
}
