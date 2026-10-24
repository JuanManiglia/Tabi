'use client'
import { useCallback, useEffect, useState } from 'react'
import { type SnapshotInfo } from '@/app/actions/compare'
import { type HistoryActions } from './actions'

export type SnapshotsState =
  | { status: 'loading'; snapshots: SnapshotInfo[] }
  | { status: 'ready'; snapshots: SnapshotInfo[] }
  /** Falta aplicar la migración 043 en Supabase. */
  | { status: 'unavailable'; snapshots: SnapshotInfo[] }
  | { status: 'error'; snapshots: SnapshotInfo[]; error: string }

/** Versiones guardadas de un día. `enabled` evita pedirlas hasta que haga falta. */
export function useDaySnapshots(tripId: string, dayId: string | null, actions: HistoryActions, enabled = true) {
  const [state, setState] = useState<SnapshotsState>({ status: 'loading', snapshots: [] })

  const reload = useCallback(async () => {
    if (!dayId) return
    const res = await actions.list(tripId, dayId)
    if (!res.ok) setState({ status: 'error', snapshots: [], error: res.error })
    else setState({ status: res.data.available ? 'ready' : 'unavailable', snapshots: res.data.snapshots })
  }, [tripId, dayId, actions])

  useEffect(() => {
    if (!enabled || !dayId) return
    setState({ status: 'loading', snapshots: [] })
    void reload()
  }, [enabled, dayId, reload])

  return { state, reload }
}
