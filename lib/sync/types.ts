// Tipos del núcleo de sincronización offline. Solo datos planos, sin I/O.

export type SyncTable = 'places' | 'trip_days'

export type Row = { id: string } & Record<string, unknown>

export type Op =
  | { opId: string; table: SyncTable; rowId: string; kind: 'insert'; row: Row; createdAt: number }
  | { opId: string; table: SyncTable; rowId: string; kind: 'update'; patch: Record<string, unknown>; createdAt: number }
  | { opId: string; table: SyncTable; rowId: string; kind: 'delete'; createdAt: number }

export type Snapshot = Record<SyncTable, Row[]>

export type DeadOp = { op: Op; reason: string; failedAt: number }
