import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import LoginPage from '../page'

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { signInWithOAuth: vi.fn() }
  })
}))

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
