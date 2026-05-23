'use client'
import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

export function ThemeToggle() {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  const toggle = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    try { localStorage.setItem('tabi-theme', next ? 'dark' : 'light') } catch {}
  }

  return (
    <button
      onClick={toggle}
      title={dark ? 'Modo claro' : 'Modo noche'}
      className="flex items-center gap-2 w-full px-3 py-2 rounded-xl text-[12px] font-medium text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors text-left"
    >
      {dark ? <Sun size={14} className="flex-shrink-0" /> : <Moon size={14} className="flex-shrink-0" />}
      {dark ? 'Modo claro' : 'Modo noche'}
    </button>
  )
}
