'use client'
import { useEffect } from 'react'

// Print toolbar + auto-fire. The browser dialog's "Guardar como PDF" IS the
// PDF export — zero dependencies. Never printed (print:hidden).
export function PrintToolbar() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 500)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="print:hidden sticky top-0 bg-neutral-50 border-b border-neutral-200 px-6 py-3 flex items-center justify-between gap-4">
      <p className="text-sm text-neutral-500">
        Vista para imprimir · elige “Guardar como PDF” en el diálogo para exportarlo
      </p>
      <button
        onClick={() => window.print()}
        className="px-4 py-1.5 rounded-lg bg-neutral-900 text-white text-sm font-semibold hover:bg-neutral-700 transition-colors shrink-0"
      >
        Imprimir
      </button>
    </div>
  )
}
