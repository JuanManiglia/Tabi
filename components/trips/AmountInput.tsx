'use client'
import { cn } from '@/lib/utils'
import { currencySymbol, CURRENCIES } from '@/lib/context/CurrencyContext'
import { type AmountConversion } from '@/lib/hooks/useAmountConversion'

/**
 * Importe + moneda con vista previa de la conversión (Ronda S4) — el bloque
 * que antes vivía solo en ExpenseSheet, compartido por todos los editores de
 * coste. Es presentacional: quien lo usa llama a useAmountConversion y le pasa
 * el resultado (`conversion`), que es también lo que sabe qué guardar.
 */
export function AmountInput({
  value, onChange, currency, onCurrencyChange, tripCurrency, label, conversion,
  autoFocus, onEnter, inputClassName,
}: {
  value: string
  onChange: (v: string) => void
  /** Moneda en la que se está tecleando el importe. */
  currency: string
  onCurrencyChange: (c: string) => void
  tripCurrency: string
  /** Etiqueta encima (costLabelFor(modo)); omitida, no se pinta. */
  label?: string
  conversion: AmountConversion
  autoFocus?: boolean
  onEnter?: () => void
  inputClassName?: string
}) {
  const { foreign, raw, converted, rateLoading } = conversion
  return (
    <div className="space-y-1">
      {label && <span className="block text-xs font-medium text-ink-muted">{label}</span>}
      <div className="flex gap-2">
        <select
          value={currency}
          onChange={e => onCurrencyChange(e.target.value)}
          aria-label="Moneda del importe"
          className="flex-shrink-0 px-2.5 py-2.5 text-sm font-semibold bg-surface-subtle border border-ink/[0.08] rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-400/30 text-ink-muted cursor-pointer"
        >
          {CURRENCIES.map(c => (
            <option key={c} value={c}>{currencySymbol(c)} {c}</option>
          ))}
        </select>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          autoFocus={autoFocus}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onEnter ? e => { if (e.key === 'Enter') onEnter() } : undefined}
          placeholder="0"
          className={cn(
            'min-w-0 flex-1 px-3 py-2.5 text-sm bg-surface-subtle border border-ink/[0.08] rounded-xl text-ink',
            'focus:outline-none focus:ring-2 focus:ring-brand-400/30 placeholder:text-ink-faint',
            '[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
            inputClassName,
          )}
        />
      </div>

      {/* Vista previa de la conversión */}
      <div className="min-h-[18px]">
        {foreign && raw != null && (
          converted != null ? (
            <p className="text-xs text-ink-muted">
              ≈ <span className="font-semibold text-ink">{currencySymbol(tripCurrency)} {converted.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              <span className="text-ink-faint"> · se guarda en {tripCurrency}</span>
            </p>
          ) : rateLoading ? (
            <p className="text-xs text-ink-faint">Buscando tipo de cambio…</p>
          ) : (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Sin tipo de cambio {currency}→{tripCurrency} — se guardará sin convertir
            </p>
          )
        )}
      </div>
    </div>
  )
}
