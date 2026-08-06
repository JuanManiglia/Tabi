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
  /** places.photo_url (Ronda M, Feature E) — si existe, el marcador es la foto
   *  del lugar en un círculo con el número de orden en un badge, en vez del
   *  pin clásico. Sin foto, o si la imagen falla al cargar (onerror), cae al
   *  pin clásico de siempre — nunca deja el marcador vacío. */
  photoUrl?: string | null
}

/** Círculo con foto + badge — compartido entre el marcador de parada
 *  (badge = número, color = el del día) y el de wishlist (badge = "D",
 *  gris, semi-transparente). `onError` deja el <img> listo para que el
 *  llamador enganche el fallback (el pin clásico o el corazón). */
export function buildPhotoCircleHTML({
  photoUrl, diameter, ringColor, badge, opacity = 1, grayscale = false,
}: {
  photoUrl: string
  diameter: number
  ringColor: string
  badge?: { text: string; bg: string } | null
  opacity?: number
  grayscale?: boolean
}): string {
  const badgeSize = Math.round(diameter * 0.42)
  return `
    <img src="${photoUrl}" alt="" loading="lazy" decoding="async"
         style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;
                border:3px solid ${ringColor};box-shadow:0 3px 8px rgba(0,0,0,0.28);
                opacity:${opacity};filter:${grayscale ? 'grayscale(1)' : 'none'};
                transition:border-color 180ms ease;" />
    ${badge ? `
      <div style="position:absolute;top:-3px;right:-3px;width:${badgeSize}px;height:${badgeSize}px;border-radius:50%;
                  background:${badge.bg};border:2px solid white;display:flex;align-items:center;justify-content:center;
                  color:white;font-size:${Math.round(badgeSize * 0.52)}px;font-weight:700;font-family:Inter,system-ui,sans-serif;
                  line-height:1;box-shadow:0 1px 3px rgba(0,0,0,0.3);opacity:${opacity};">${badge.text}</div>
    ` : ''}
  `
}

/**
 * Marcador de parada. Con foto (places.photo_url): círculo ~46px (56px
 * seleccionado) con la foto, borde blanco 3px (coral si está seleccionado) y
 * badge numérico con el color DEL DÍA (nunca de categoría — Wanderlog-style,
 * ver DAY_COLORS en el llamador). Sin foto — o si falla la carga — pin plano
 * clásico: cuerpo de color liso, borde blanco fino, número/icono centrado.
 */
export function createPlacePinElement({ category, orderNumber, selected, color: colorOverride, photoUrl }: CreatePinOptions): HTMLElement {
  const cfg   = CATEGORY_CONFIG[category]
  const color = colorOverride ?? cfg.dot
  const wrapper = document.createElement('div')

  const renderClassicPin = () => {
    const Icon = cfg.icon
    const w = selected ? 34 : 28
    const h = selected ? 44 : 36
    const inner = orderNumber != null
      ? `<div style="position:absolute;top:${selected ? 6 : 5}px;left:0;right:0;text-align:center;color:white;font-size:${selected ? 14 : 12}px;font-weight:700;font-family:Inter,system-ui,sans-serif;line-height:1;letter-spacing:-0.02em;">${orderNumber}</div>`
      : `<div style="position:absolute;top:${selected ? 6 : 5}px;left:50%;transform:translateX(-50%);display:flex;align-items:center;justify-content:center;color:white;">${renderToStaticMarkup(createElement(Icon, { size: selected ? 15 : 13, color: 'white', strokeWidth: 2.5 }))}</div>`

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
  }

  if (photoUrl) {
    const d = selected ? 56 : 46
    wrapper.className = 'tabi-place-pin tabi-place-photo-pin'
    wrapper.style.cssText = [
      'position:relative',
      `width:${d}px`,
      `height:${d}px`,
      'cursor:pointer',
      'pointer-events:auto',
      'transform-origin:50% 50%',
      'transition:width 180ms cubic-bezier(0.23,1,0.32,1),height 180ms cubic-bezier(0.23,1,0.32,1)',
    ].join(';')
    wrapper.innerHTML = buildPhotoCircleHTML({
      photoUrl, diameter: d,
      ringColor: selected ? '#ff6b6b' : '#ffffff',
      badge: orderNumber != null ? { text: String(orderNumber), bg: color } : null,
    }) + (selected ? `
      <div style="position:absolute;inset:-8px;border-radius:50%;background:${color};opacity:0.3;animation:tabi-pin-pulse-circle 1.8s ease-out infinite;pointer-events:none;z-index:-1;"></div>
    ` : '')
    // Foto rota/404 → cae al pin clásico, nunca deja el marcador vacío.
    const img = wrapper.querySelector('img')
    if (img) img.addEventListener('error', renderClassicPin, { once: true })
  } else {
    renderClassicPin()
  }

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
    @keyframes tabi-pin-pulse-circle {
      0%   { transform: scale(0.6); opacity: 0.5; }
      75%  { transform: scale(1.25); opacity: 0;  }
      100% { transform: scale(1.25); opacity: 0;  }
    }
    .tabi-place-pin:hover { transform: translateY(-2px) scale(1.08); }
    .tabi-photo-spot-pin:hover { transform: translateY(-2px) scale(1.08); }
  `
  document.head.appendChild(style)
  stylesInjected = true
}
