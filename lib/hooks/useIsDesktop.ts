'use client'
import { useEffect, useState } from 'react'

/**
 * Tracks whether the viewport is currently desktop-width (>= md breakpoint).
 * Defaults to `false` on first render so SSR + initial mobile clients match —
 * components should be tolerant of a single frame of "mobile" before this hook
 * updates after mount.
 */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(min-width: 768px)')
    const update = () => setIsDesktop(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  return isDesktop
}
