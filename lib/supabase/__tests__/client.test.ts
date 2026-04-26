import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@supabase/ssr', () => ({
  createBrowserClient: vi.fn(() => ({ auth: { getSession: vi.fn() } })),
}))

describe('createClient (browser)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.resetModules()
  })

  it('creates a singleton client', async () => {
    const { createClient } = await import('../client')
    const a = createClient()
    const b = createClient()
    expect(a).toBe(b)
  })
})
