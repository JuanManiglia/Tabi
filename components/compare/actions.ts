'use client'
// Las acciones de servidor que usa la pantalla, agrupadas para poder
// sustituirlas por simulaciones en la página de verificación (sin sesión ni BD).

import { applyDayPlan, listDaySnapshots, restoreDaySnapshot } from '@/app/actions/compare'

export interface HistoryActions {
  list: typeof listDaySnapshots
  restore: typeof restoreDaySnapshot
}

export interface CompareActions extends HistoryActions {
  apply: typeof applyDayPlan
}

export const realHistoryActions: HistoryActions = { list: listDaySnapshots, restore: restoreDaySnapshot }
export const realCompareActions: CompareActions = { ...realHistoryActions, apply: applyDayPlan }
