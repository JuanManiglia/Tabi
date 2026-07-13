import { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { TabiLoader } from '@/components/brand/TabiLoader'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** Ocupa todo el ancho del contenedor. */
  fullWidth?: boolean
  /** Muestra la maleta girando y bloquea el botón mientras dura la acción. */
  loading?: boolean
  /** Icono a la izquierda del texto (se oculta durante loading). */
  leadingIcon?: ReactNode
}

/**
 * El botón de Tabi. Fuente única de verdad para todo lo pulsable: variantes,
 * tamaños, ancho completo y un estado de carga que muestra la maleta girando
 * (nuestro sello, en vez de un spinner genérico). Press state táctil incluido.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  loading,
  leadingIcon,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium rounded-xl select-none whitespace-nowrap',
        'transition-[background-color,box-shadow,border-color,transform,opacity] duration-150',
        'active:scale-[0.97] motion-reduce:active:scale-100',
        'disabled:opacity-60 disabled:pointer-events-none',
        variant === 'primary'   && 'bg-brand-400 text-white hover:bg-brand-500 shadow-floating active:shadow-none',
        variant === 'secondary' && 'bg-surface border border-ink/[0.08] text-ink hover:border-ink/[0.18] hover:bg-surface-subtle shadow-card-rest',
        variant === 'danger'    && 'bg-red-500 text-white hover:bg-red-600',
        variant === 'ghost'     && 'text-ink-muted hover:text-ink hover:bg-surface-subtle',
        size === 'xs' && 'px-2.5 py-1.5 text-2xs',
        size === 'sm' && 'px-3 py-2 text-xs',
        size === 'md' && 'px-4 py-2.5 text-sm',
        size === 'lg' && 'px-6 py-3 text-base',
        fullWidth && 'w-full',
        className
      )}
      {...props}
    >
      {loading
        ? <TabiLoader size={size === 'lg' ? 20 : 16} variant="tumble" className="flex-shrink-0" />
        : leadingIcon}
      {children}
    </button>
  )
}
