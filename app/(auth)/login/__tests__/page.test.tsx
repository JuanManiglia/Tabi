import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import LoginPage from '../page'
import { LOCALE_COOKIE } from '@/lib/i18n'

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { signInWithOAuth: vi.fn() }
  })
}))

// La página detecta el idioma por la cookie del switcher o, si no existe,
// navigator.language — en jsdom éste es 'en-US' por defecto, lo que hacía
// que el test dependiera del entorno en vez de ser determinista. Forzamos
// español con la misma cookie real que lee detectLocale().
beforeEach(() => {
  document.cookie = `${LOCALE_COOKIE}=es`
})

describe('LoginPage', () => {
  it('renders Google sign-in button', () => {
    render(<LoginPage />)
    expect(screen.getByRole('button', { name: /google/i })).toBeInTheDocument()
  })

  it('renders app name and tagline', () => {
    render(<LoginPage />)
    // Brand wordmark renders as a lowercase "tabi" + accent "." in separate spans
    expect(screen.getByText('tabi')).toBeInTheDocument()
    expect(screen.getByText(/planifica viajes con tu gente/i)).toBeInTheDocument()
  })
})
