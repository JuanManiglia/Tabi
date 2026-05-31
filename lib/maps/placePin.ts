'use client'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { CATEGORY_CONFIG } from '@/components/itinerary/categoryConfig'
import { type PlaceCategory } from '@/lib/trips/places'

interface CreatePinOptions {
  category: PlaceCategory
  orderNumber?: number
  selected?: boolean
}

/** Builds the DOM element for a teardrop Tabi pin (used as AdvancedMarkerElement content). */
export function createPlacePinElement({ category, orderNumber, selected }: CreatePinOptions): HTMLElement {
  const cfg     = CATEGORY_CONFIG[category]
  const Icon    = cfg.icon
  const color   = cfg.dot
  const iconSvg = renderToStaticMarkup(createElement(Icon, { size: 16, color: 'white', strokeWidth: 2.4 }))

  const w  = selected ? 44 : 36
  const h  = selected ? 52 : 42
  const yOffset = selected ? 8 : 6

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
    <svg width="${w}" height="${h}" viewBox="0 0 36 42" xmlns="http://www.w3.org/2000/svg"
         style="display:block;filter:drop-shadow(0 3px 6px rgba(0,0,0,${selected ? 0.45 : 0.28}));">
      <path d="M18 0C8.06 0 0 8.06 0 18C0 31 18 42 18 42S36 31 36 18C36 8.06 27.94 0 18 0Z"
            fill="${color}" stroke="white" stroke-width="${selected ? 2.5 : 2}"/>
    </svg>
    <div style="position:absolute;top:${yOffset}px;left:50%;transform:translateX(-50%);width:18px;height:18px;display:flex;align-items:center;justify-content:center;color:white;">
      ${iconSvg}
    </div>
    ${orderNumber != null ? `
      <div style="position:absolute;top:-2px;right:-2px;min-width:16px;height:16px;padding:0 4px;border-radius:9px;background:#0F0D0B;color:white;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;font-family:Inter,sans-serif;border:1.5px solid white;line-height:1;letter-spacing:-0.02em;">
        ${orderNumber}
      </div>
    ` : ''}
    ${selected ? `
      <div style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:${w + 12}px;height:${w + 12}px;border-radius:50%;background:${color};opacity:0.4;animation:tabi-pin-pulse 1.6s ease-out infinite;pointer-events:none;z-index:-1;"></div>
    ` : ''}
  `

  return wrapper
}

/** Inject a single global stylesheet for the pulse animation. Idempotent. */
let stylesInjected = false
export function ensurePinStyles() {
  if (typeof document === 'undefined' || stylesInjected) return
  const style = document.createElement('style')
  style.id = 'tabi-pin-styles'
  style.textContent = `
    @keyframes tabi-pin-pulse {
      0%   { transform: translateX(-50%) scale(0.4); opacity: 0.5; }
      80%  { transform: translateX(-50%) scale(1.2); opacity: 0;   }
      100% { transform: translateX(-50%) scale(1.2); opacity: 0;   }
    }
    .tabi-place-pin:hover { transform: translateY(-2px) scale(1.08); }
  `
  document.head.appendChild(style)
  stylesInjected = true
}
