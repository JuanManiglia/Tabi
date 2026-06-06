'use client'

import { cn } from '@/lib/utils'

/**
 * The brand mark for Tabi: a suitcase with a tag bearing 旅 ("travel") and a
 * mountain motif. Source is /public/tabi-icon.png (a clean 1024×1024 export
 * produced by scripts/build-app-icons.mjs from /icon.png at the repo root).
 *
 * `variant` controls whether we stack the wordmark below the icon.
 */

type Variant = 'icon' | 'lockup'

interface Props {
  variant?: Variant
  /** Pixel size of the icon. The wordmark in lockup mode scales from it. */
  size?: number
  className?: string
  /** Optional className applied to the "tabi" wordmark in lockup mode. */
  wordmarkClassName?: string
}

export function TabiLogo({
  variant = 'icon',
  size = 96,
  className,
  wordmarkClassName,
}: Props) {
  if (variant === 'lockup') {
    return (
      <div className={cn('flex flex-col items-center gap-2', className)}>
        <img
          src="/tabi-icon.png"
          alt="Tabi"
          width={size}
          height={size}
          style={{ width: size, height: size }}
          className="block select-none pointer-events-none"
          draggable={false}
        />
        <span
          className={cn(
            'font-display font-bold tracking-tight lowercase leading-none',
            wordmarkClassName,
          )}
          style={{ fontSize: Math.round(size * 0.38) }}
        >
          tabi
        </span>
      </div>
    )
  }

  return (
    <img
      src="/tabi-icon.png"
      alt="Tabi"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={cn('block select-none pointer-events-none', className)}
      draggable={false}
    />
  )
}
