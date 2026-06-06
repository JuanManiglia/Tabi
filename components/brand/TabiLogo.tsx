'use client'

import { cn } from '@/lib/utils'

/**
 * The brand mark for Tabi. Renders the suitcase + mountain icon and, optionally,
 * the "tabi" wordmark below it. Source asset is /public/tabi-logo.png — a single
 * composition that contains every variant; we crop with object-fit + position
 * so we don't have to ship a dozen separate PNGs.
 *
 * The PNG layout (~600×400) places the full icon+wordmark lockup on the left
 * (roughly x 0–48%, y 0–88%) and a clean icon-only variant on the top right
 * (roughly x 50–67%, y 6–32%). The crop values below were tuned to those
 * regions so the icon shows cleanly without any of the neighbouring artwork.
 */

type Variant = 'icon' | 'lockup'

interface Props {
  variant?: Variant
  /** Pixel size of the icon. The wordmark in lockup mode scales from it. */
  size?: number
  className?: string
}

const ICON_CROP = {
  // The icon-only sample on the top-right of the source image.
  backgroundSize: '215% auto',
  backgroundPosition: '76% 14%',
}

const LOCKUP_CROP = {
  // The big lockup on the left (icon over the "tabi" wordmark).
  backgroundSize: '255% auto',
  backgroundPosition: '13% 45%',
}

export function TabiLogo({ variant = 'icon', size = 96, className }: Props) {
  const crop = variant === 'lockup' ? LOCKUP_CROP : ICON_CROP
  const height = variant === 'lockup' ? Math.round(size * 1.35) : size

  return (
    <div
      role="img"
      aria-label="Tabi"
      className={cn('shrink-0', className)}
      style={{
        width: size,
        height,
        backgroundImage: 'url(/tabi-logo.png)',
        backgroundRepeat: 'no-repeat',
        backgroundSize: crop.backgroundSize,
        backgroundPosition: crop.backgroundPosition,
      }}
    />
  )
}
