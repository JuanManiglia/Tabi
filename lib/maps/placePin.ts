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

/**
 * Pin plano estilo Wanderlog/Google Maps: cuerpo de color liso, borde blanco
 * fino, UNA sombra sutil. El número de parada va BLANCO y centrado dentro del
 * pin (no en un badge negro externo). Los marcadores sin número (POI, wishlist)
 * muestran el icono de categoría dentro. Se acabaron los 5 efectos apilados.
 */
export function createPlacePinElement({ category, orderNumber, selected, color: colorOverride }: CreatePinOptions): HTMLElement {
  const cfg   = CATEGORY_CONFIG[category]
  const Icon  = cfg.icon
  const color = colorOverride ?? cfg.dot

  const w = selected ? 34 : 28
  const h = selected ? 44 : 36

  // Contenido central: número de parada (prioritario) o icono de categoría.
  const inner = orderNumber != null
    ? `<div style="position:absolute;top:${selected ? 6 : 5}px;left:0;right:0;text-align:center;color:white;font-size:${selected ? 14 : 12}px;font-weight:700;font-family:Inter,system-ui,sans-serif;line-height:1;letter-spacing:-0.02em;">${orderNumber}</div>`
    : `<div style="position:absolute;top:${selected ? 6 : 5}px;left:50%;transform:translateX(-50%);display:flex;align-items:center;justify-content:center;color:white;">${renderToStaticMarkup(createElement(Icon, { size: selected ? 15 : 13, color: 'white', strokeWidth: 2.5 }))}</div>`

  const wrapper = document.createElement('div')
  wrapper.className = 'tabi-place-pin'
  wrapper.style.cssText = [
    'position:relative',
    `width:${w}px`,
    `height:${h}px`,
    'cursor:pointer',
    'pointer-events:auto',
    'transform-origin:50% 100%',
    'transition:transform 180ms cubic-bezier(0.23,1,0.32,1)',
  ].join(';')

  wrapper.innerHTML = `
    <svg width="${w}" height="${h}" viewBox="0 0 28 36" xmlns="http://www.w3.org/2000/svg"
         style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,${selected ? 0.35 : 0.28}));">
      <path d="M14 0C6.27 0 0 6.27 0 14C0 24.5 14 36 14 36S28 24.5 28 14C28 6.27 21.73 0 14 0Z"
            fill="${color}" stroke="white" stroke-width="${selected ? 2.4 : 2}"/>
    </svg>
    ${inner}
    ${selected ? `
      <div style="position:absolute;left:50%;bottom:4px;transform:translateX(-50%);width:${w + 14}px;height:${w + 14}px;border-radius:50%;background:${color};opacity:0.35;animation:tabi-pin-pulse 1.8s ease-out infinite;pointer-events:none;z-index:-1;"></div>
    ` : ''}
  `

  return wrapper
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
