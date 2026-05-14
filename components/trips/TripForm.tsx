'use client'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { type TripWithStatus } from '@/lib/trips/queries'

type TripFormProps = {
  action: (formData: FormData) => Promise<void>
  trip?: TripWithStatus
  submitLabel?: string
}

export function TripForm({ action, trip, submitLabel = 'Crear viaje' }: TripFormProps) {
  return (
    <form action={action} className="space-y-5">
      <Input
        id="title"
        name="title"
        label="Nombre del viaje"
        placeholder="Japón 2026"
        defaultValue={trip?.title}
        required
      />
      <div className="grid grid-cols-2 gap-4">
        <Input
          id="start_date"
          name="start_date"
          label="Fecha de inicio"
          type="date"
          defaultValue={trip?.start_date ?? undefined}
        />
        <Input
          id="end_date"
          name="end_date"
          label="Fecha de fin"
          type="date"
          defaultValue={trip?.end_date ?? undefined}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-700">Divisa base</label>
          <select
            name="currency"
            defaultValue={trip?.currency ?? 'EUR'}
            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            {['EUR', 'USD', 'GBP', 'JPY', 'MXN'].map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <Input
          id="budget"
          name="budget"
          label="Presupuesto (opcional)"
          type="number"
          min="0"
          placeholder="3000"
          defaultValue={trip?.budget ?? undefined}
        />
      </div>
      <Button type="submit" className="w-full" size="lg">{submitLabel}</Button>
    </form>
  )
}
