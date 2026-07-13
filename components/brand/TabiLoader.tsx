'use client'

// Maleta de carga animada — el icono de Tabi (maleta con el monte Fuji + camino
// dentro y la etiqueta 旅 colgando) rebota con squash & stretch mientras la
// etiqueta se balancea. Para splash, login y cargas que llevan tiempo.
// Recreado en SVG (no el PNG) para animar cada parte. Solo CSS transform.

export function TabiLoader({ size = 96, label, className }: {
  size?: number
  label?: string
  className?: string
}) {
  return (
    <div className={`flex flex-col items-center gap-4 ${className ?? ''}`}>
      <svg width={size} height={size * 1.16} viewBox="0 0 200 232" fill="none" role="img" aria-label="Cargando">
        {/* Sombra en el suelo */}
        <ellipse className="tabi-loader-shadow" cx="100" cy="222" rx="46" ry="7" fill="#1a1714" />

        {/* Maleta (rebota) */}
        <g className="tabi-loader-bag">
          {/* Asa */}
          <path d="M74 72 V56 a10 10 0 0 1 10 -10 h32 a10 10 0 0 1 10 10 V72"
                stroke="#2b3a4a" strokeWidth="7" strokeLinecap="round" fill="none" />
          {/* Cuerpo */}
          <rect x="42" y="68" width="116" height="112" rx="20" fill="#f4efe6" stroke="#2b3a4a" strokeWidth="8" />
          {/* Recorte del interior para la escena */}
          <clipPath id="tabi-bag-clip">
            <rect x="47" y="73" width="106" height="102" rx="15" />
          </clipPath>
          <g clipPath="url(#tabi-bag-clip)">
            {/* cielo cálido */}
            <rect x="47" y="73" width="106" height="102" fill="#f7ede4" />
            {/* montaña (Fuji) */}
            <path d="M47 176 L92 108 L118 140 L138 118 L153 176 Z" fill="#38495c" />
            {/* nieve del pico */}
            <path d="M92 108 L82 122 q10 -6 20 0 Z" fill="#f4efe6" />
            {/* camino serpenteante */}
            <path d="M100 176 q-6 -22 8 -34 q12 -10 2 -26" stroke="#f4efe6" strokeWidth="7" fill="none" strokeLinecap="round" opacity="0.9" />
          </g>
          {/* Costura central */}
          <line x1="80" y1="70" x2="80" y2="178" stroke="#2b3a4a" strokeWidth="5" opacity="0.85" />
          {/* Patas */}
          <rect x="58" y="178" width="16" height="12" rx="4" fill="#2b3a4a" />
          <rect x="126" y="178" width="16" height="12" rx="4" fill="#2b3a4a" />
        </g>

        {/* Etiqueta 旅 (se balancea, cuelga del asa derecha) */}
        <g className="tabi-loader-tag">
          <path d="M119 58 q10 -4 16 6" stroke="#2b3a4a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M132 64 l22 8 8 22 -14 26 -24 -9 -6 -24 Z" fill="#ff6b6b" stroke="#e14b4b" strokeWidth="2" />
          <circle cx="141" cy="74" r="3" fill="#f4efe6" />
          <text x="146" y="100" fontSize="22" fontWeight="700" fill="#f4efe6" textAnchor="middle"
                fontFamily="system-ui, sans-serif">旅</text>
        </g>
      </svg>

      {label && (
        <p className="text-[12px] tracking-wide text-ink-faint flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
          {label}
        </p>
      )}
    </div>
  )
}
