'use client'
import { useEffect, useState } from 'react'

/**
 * Resultado de una media query. `null` hasta que el componente se monta (en el
 * servidor no hay ventana): quien lo use debe esperar a tener un booleano antes
 * de decidir qué pintar, para no mostrar un frame equivocado.
 */
export function useMediaQuery(query: string): boolean | null {
  const [matches, setMatches] = useState<boolean | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia(query)
    const update = () => setMatches(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [query])

  return matches
}
