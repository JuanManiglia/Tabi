'use client'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { type PlaceCategory } from '@/lib/trips/places'

interface CreatePinOptions {
  category: PlaceCategory
  orderNumber?: number
  selected?: boolean
  /** Body color override. Defaults to the category color; pass the day color
   *  to colour-code pins by day (Wanderlog-style) while keeping the category
   *  icon inside for at-a-glance type. */
  color?: string
}

/** Premium teardrop pin: gradient body, inner highlight, soft drop shadow. */
export function createPlacePinElement({ category, orderNumber, selected, color: colorOverride }: CreatePinOptions): HTMLElement {
  const cfg     = CATEGORY_CONFIG[category]
  const Icon    = cfg.icon
  const color   = colorOverride ?? cfg.dot
  const colorDark = darken(color, 0.22) // bottom of gradient
  const iconSvg = renderToStaticMarkup(createElement(Icon, { size: 16, color: 'white', strokeWidth: 2.4 }))

  const w = selected ? 46 : 38
  const h = selected ? 56 : 46
  const yOffset = selected ? 8 : 6

  // Unique gradient ids so multiple pins on the same map don't collide
  const gid = `tabi-pin-${color.replace('#', '')}-${selected ? 's' : 'n'}`

  const wrapper = document.createElement('div')
  wrapper.className = 'tabi-place-pin'
  wrapper.style.cssText = [
    'position:relative',
    `width:${w}px`,
    `height:${h}px`,
    'cursor:pointer',
    'pointer-events:auto',
    'transform-origin:50% 100%',
    'transition:transform 200ms cubic-bezier(0.23,1,0.32,1)',
  ].join(';')

  wrapper.innerHTML = `
    <svg width="${w}" height="${h}" viewBox="0 0 38 46" xmlns="http://www.w3.org/2000/svg"
         style="display:block;filter:drop-shadow(0 4px 6px rgba(0,0,0,${selected ? 0.45 : 0.32})) drop-shadow(0 1px 2px rgba(0,0,0,0.15));">
      <defs>
        <linearGradient id="${gid}-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"  stop-color="${color}"/>
          <stop offset="100%" stop-color="${colorDark}"/>
        </linearGradient>
        <radialGradient id="${gid}-shine" cx="0.35" cy="0.28" r="0.55">
          <stop offset="0%"  stop-color="white" stop-opacity="0.55"/>
          <stop offset="60%" stop-color="white" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path d="M19 0C8.51 0 0 8.51 0 19C0 33 19 46 19 46S38 33 38 19C38 8.51 29.49 0 19 0Z"
            fill="url(#${gid}-body)" stroke="white" stroke-width="${selected ? 2.6 : 2.2}"/>
      <path d="M19 0C8.51 0 0 8.51 0 19C0 33 19 46 19 46S38 33 38 19C38 8.51 29.49 0 19 0Z"
            fill="url(#${gid}-shine)"/>
      <circle cx="19" cy="17" r="13" fill="rgba(0,0,0,0.10)"/>
    </svg>
    <div style="position:absolute;top:${yOffset}px;left:50%;transform:translateX(-50%);width:18px;height:18px;display:flex;align-items:center;justify-content:center;color:white;filter:drop-shadow(0 1px 1px rgba(0,0,0,0.35));">
      ${iconSvg}
    </div>
    ${orderNumber != null ? `
      <div style="position:absolute;top:-3px;right:-3px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#0F0D0B;color:white;display:flex;align-items:center;justify-content:center;font-size:9.5px;font-weight:800;font-family:Inter,sans-serif;border:1.75px solid white;line-height:1;letter-spacing:-0.02em;box-shadow:0 1px 3px rgba(0,0,0,0.25);">
        ${orderNumber}
      </div>
    ` : ''}
    ${selected ? `
      <div style="position:absolute;left:50%;bottom:6px;transform:translateX(-50%);width:${w + 16}px;height:${w + 16}px;border-radius:50%;background:${color};opacity:0.4;animation:tabi-pin-pulse 1.8s ease-out infinite;pointer-events:none;z-index:-1;"></div>
    ` : ''}
  `

  return wrapper
}

/** Darkens a hex color by `amount` (0 to 1) — pure helper, no DOM. */
function darken(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const r = Math.max(0, Math.round(((n >> 16) & 0xff) * (1 - amount)))
  const g = Math.max(0, Math.round(((n >> 8)  & 0xff) * (1 - amount)))
  const b = Math.max(0, Math.round((n         & 0xff) * (1 - amount)))
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')
}

let stylesInjected = false
export function ensurePinStyles() {
  if (typeof document === 'undefined' || stylesInjected) return
  const style = document.createElement('style')
  style.id = 'tabi-pin-styles'
  style.textContent = `
    @keyframes tabi-pin-pulse {
      0%   { transform: translateX(-50%) scale(0.35); opacity: 0.55; }
      75%  { transform: translateX(-50%) scale(1.35); opacity: 0;   }
      100% { transform: translateX(-50%) scale(1.35); opacity: 0;   }
    }
    .tabi-place-pin:hover { transform: translateY(-2px) scale(1.08); }
    .tabi-photo-spot-pin:hover { transform: translateY(-2px) scale(1.08); }
  `
  document.head.appendChild(style)
  stylesInjected = true
}
