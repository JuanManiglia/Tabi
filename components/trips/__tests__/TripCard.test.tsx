import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TripCard } from '../TripCard'

const mockTrip = {
  id: '1',
  owner_id: 'u1',
  title: 'Japón 2026',
  cover_url: null,
  cover_attribution: null,
  start_date: '2026-09-01',
  end_date: '2026-09-16',
  currency: 'EUR',
  budget: 3000,
  day_end_min: 1320,
  day_start_min: 540,
  notes: null,
  is_public: false,
  is_template: false,
  template_description: null,
  opt_in_explore: false,
  opt_in_explore_at: null,
  template_published_at: null,
  share_token: 'abc123',
  created_at: '2026-01-01',
  status: 'planning' as const,
  destinations: [{ city: 'Tokyo', country: 'Japan', lat: null, lng: null }],
}

describe('TripCard', () => {
  it('renders trip title', () => {
    render(<TripCard trip={mockTrip} />)
    expect(screen.getByText('Japón 2026')).toBeInTheDocument()
  })

  it('renders destination city', () => {
    render(<TripCard trip={mockTrip} />)
    expect(screen.getByText(/Tokyo/)).toBeInTheDocument()
  })

  it('renders status badge', () => {
    render(<TripCard trip={mockTrip} />)
    expect(screen.getByText(/planificando/i)).toBeInTheDocument()
  })
})
