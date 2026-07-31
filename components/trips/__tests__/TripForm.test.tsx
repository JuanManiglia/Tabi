import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TripForm } from '../TripForm'

const noopAction = vi.fn()

describe('TripForm', () => {
  it('renders title input', () => {
    render(<TripForm action={noopAction} />)
    expect(screen.getByLabelText(/nombre del viaje/i)).toBeInTheDocument()
  })

  it('renders date inputs', () => {
    render(<TripForm action={noopAction} />)
    expect(screen.getByLabelText(/fecha de inicio/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/fecha de fin/i)).toBeInTheDocument()
  })

  it('renders submit button with custom label', () => {
    render(<TripForm action={noopAction} submitLabel="Guardar cambios" />)
    expect(screen.getByRole('button', { name: /guardar cambios/i })).toBeInTheDocument()
  })

  it('pre-fills values when editing existing trip', () => {
    const trip = {
      id: '1', owner_id: 'u1', title: 'Japón 2026', start_date: '2026-09-01', end_date: '2026-09-16',
      currency: 'EUR', budget: 3000, day_end_min: 1320, day_start_min: 540, notes: null, cover_url: null, cover_attribution: null,
      is_public: false, is_template: false, template_description: null,
      opt_in_explore: false, opt_in_explore_at: null, template_published_at: null,
      share_token: 'abc', created_at: '2026-01-01',
      status: 'planning' as const, destinations: [],
    }
    render(<TripForm action={noopAction} trip={trip} />)
    expect(screen.getByDisplayValue('Japón 2026')).toBeInTheDocument()
  })
})
