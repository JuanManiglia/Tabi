'use client'
import { type TripWithStatus } from '@/lib/trips/queries'

type TripFormProps = {
  action: (formData: FormData) => Promise<void>
  trip?: TripWithStatus
  submitLabel?: string
}

const inputClass =
  'w-full px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink placeholder:text-ink-faint transition-colors'

const labelClass = 'block text-xs font-medium text-ink-muted mb-1'

const CURRENCIES = ['EUR', 'USD', 'GBP', 'JPY', 'MXN', 'CHF', 'CAD', 'AUD'] as const

export function TripForm({ action, trip, submitLabel = 'Crear viaje' }: TripFormProps) {
  return (
    <form action={action} className="space-y-5">
      {/* Trip title */}
      <div>
        <label htmlFor="title" className={labelClass}>
          Nombre del viaje
        </label>
        <input
          id="title"
          name="title"
          type="text"
          placeholder="Japón 2026"
          defaultValue={trip?.title}
          required
          className={inputClass}
        />
      </div>

      {/* Dates */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="start_date" className={labelClass}>
            Fecha de inicio
          </label>
          <input
            id="start_date"
            name="start_date"
            type="date"
            defaultValue={trip?.start_date ?? undefined}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="end_date" className={labelClass}>
            Fecha de fin
          </label>
          <input
            id="end_date"
            name="end_date"
            type="date"
            defaultValue={trip?.end_date ?? undefined}
            className={inputClass}
          />
        </div>
      </div>

      {/* Currency + Budget */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="currency" className={labelClass}>
            Divisa base
          </label>
          <select
            id="currency"
            name="currency"
            defaultValue={trip?.currency ?? 'EUR'}
            className={inputClass}
          >
            {CURRENCIES.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="budget" className={labelClass}>
            Presupuesto (opcional)
          </label>
          <input
            id="budget"
            name="budget"
            type="number"
            min="0"
            placeholder="3000"
            defaultValue={trip?.budget ?? undefined}
            className={inputClass}
          />
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit"
        className="bg-brand-400 text-white hover:bg-brand-500 font-semibold rounded-2xl py-3 px-6 w-full transition-colors"
      >
        {submitLabel}
      </button>
    </form>
  )
}
