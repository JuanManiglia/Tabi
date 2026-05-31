'use client'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { Camera } from 'lucide-react'

interface CreateOptions {
  selected?: boolean
}

const COLOR = '#a78bfa' // violet — clearly differentiated from category pins

/** Builds a teardrop pin used to represent a community photo spot. */
export function createPhotoSpotPinElement({ selected }: CreateOptions = {}): HTMLElement {
  const iconSvg = renderToStaticMarkup(createElement(Camera, { size: 14, color: 'white', strokeWidth: 2.4 }))
  const w  = selected ? 38 : 32
  const h  = selected ? 44 : 38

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
    <svg width="${w}" height="${h}" viewBox="0 0 32 38" xmlns="http://www.w3.org/2000/svg"
         style="display:block;filter:drop-shadow(0 3px 6px rgba(0,0,0,${selected ? 0.45 : 0.3}));">
      <path d="M16 0C7.16 0 0 7.16 0 16C0 28 16 38 16 38S32 28 32 16C32 7.16 24.84 0 16 0Z"
            fill="${COLOR}" stroke="white" stroke-width="${selected ? 2.4 : 2}"/>
    </svg>
    <div style="position:absolute;top:${selected ? 7 : 5}px;left:50%;transform:translateX(-50%);width:16px;height:16px;display:flex;align-items:center;justify-content:center;color:white;">
      ${iconSvg}
    </div>
  `

  return wrapper
}

let stylesInjected = false
export function ensurePhotoSpotPinStyles() {
  if (typeof document === 'undefined' || stylesInjected) return
  const style = document.createElement('style')
  style.id = 'tabi-photo-spot-pin-styles'
  style.textContent = `
    .tabi-photo-spot-pin:hover { transform: translateY(-2px) scale(1.08); }
  `
  document.head.appendChild(style)
  stylesInjected = true
}
