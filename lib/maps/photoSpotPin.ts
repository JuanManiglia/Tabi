'use client'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Camera } from 'lucide-react'

interface CreateOptions {
  selected?: boolean
}

const COLOR     = '#a78bfa' // violet — clearly differentiated from category pins
const COLOR_DARK = '#7c5fd6'

/** Premium teardrop pin used to represent a community photo spot. */
export function createPhotoSpotPinElement({ selected }: CreateOptions = {}): HTMLElement {
  const iconSvg = renderToStaticMarkup(createElement(Camera, { size: 14, color: 'white', strokeWidth: 2.4 }))
  const w  = selected ? 40 : 34
  const h  = selected ? 48 : 42
  const gid = `tabi-spot-pin-${selected ? 's' : 'n'}`

  const wrapper = document.createElement('div')
  wrapper.className = 'tabi-photo-spot-pin'
  wrapper.style.cssText = [
    'position:relative',
    `width:${w}px`,
    `height:${h}px`,
    'cursor:pointer',
    'transform-origin:50% 100%',
    'transition:transform 200ms cubic-bezier(0.23,1,0.32,1)',
  ].join(';')

  wrapper.innerHTML = `
    <svg width="${w}" height="${h}" viewBox="0 0 34 42" xmlns="http://www.w3.org/2000/svg"
         style="display:block;filter:drop-shadow(0 4px 6px rgba(0,0,0,${selected ? 0.45 : 0.32})) drop-shadow(0 1px 2px rgba(0,0,0,0.15));">
      <defs>
        <linearGradient id="${gid}-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"  stop-color="${COLOR}"/>
          <stop offset="100%" stop-color="${COLOR_DARK}"/>
        </linearGradient>
        <radialGradient id="${gid}-shine" cx="0.35" cy="0.28" r="0.55">
          <stop offset="0%"  stop-color="white" stop-opacity="0.55"/>
          <stop offset="60%" stop-color="white" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path d="M17 0C7.61 0 0 7.61 0 17C0 30 17 42 17 42S34 30 34 17C34 7.61 26.39 0 17 0Z"
            fill="url(#${gid}-body)" stroke="white" stroke-width="${selected ? 2.6 : 2.2}"/>
      <path d="M17 0C7.61 0 0 7.61 0 17C0 30 17 42 17 42S34 30 34 17C34 7.61 26.39 0 17 0Z"
            fill="url(#${gid}-shine)"/>
      <circle cx="17" cy="15" r="11.5" fill="rgba(0,0,0,0.10)"/>
    </svg>
    <div style="position:absolute;top:${selected ? 7 : 5}px;left:50%;transform:translateX(-50%);width:16px;height:16px;display:flex;align-items:center;justify-content:center;color:white;filter:drop-shadow(0 1px 1px rgba(0,0,0,0.35));">
      ${iconSvg}
    </div>
    ${selected ? `
      <div style="position:absolute;left:50%;bottom:6px;transform:translateX(-50%);width:${w + 16}px;height:${w + 16}px;border-radius:50%;background:${COLOR};opacity:0.4;animation:tabi-pin-pulse 1.8s ease-out infinite;pointer-events:none;z-index:-1;"></div>
    ` : ''}
  `

  return wrapper
}

/** Kept as a no-op for backwards compat — pulse keyframes live in placePin.ts */
export function ensurePhotoSpotPinStyles() {}
