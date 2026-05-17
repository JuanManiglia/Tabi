'use client'
import { createContext, useContext, useState } from 'react'
import CreateTripModal from '@/components/trips/CreateTripModal'

interface TripCreateContextValue {
  openCreateModal: () => void
}

const TripCreateContext = createContext<TripCreateContextValue>({ openCreateModal: () => {} })

export function TripCreateProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)

  return (
    <TripCreateContext.Provider value={{ openCreateModal: () => setOpen(true) }}>
      {children}
      <CreateTripModal open={open} onClose={() => setOpen(false)} />
    </TripCreateContext.Provider>
  )
}

export function useTripCreate() {
  return useContext(TripCreateContext)
}
