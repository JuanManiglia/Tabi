import { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
}

export function Button({ variant = 'primary', size = 'md', className, children, ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-medium rounded-xl transition-[background-color,box-shadow,transform,opacity] duration-150 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.97]',
        variant === 'primary'   && 'bg-brand-400 text-white hover:bg-brand-500 shadow-floating active:shadow-none',
        variant === 'secondary' && 'bg-surface border border-ink/10 text-ink hover:border-ink/20 hover:bg-surface-subtle shadow-card active:bg-surface-subtle',
        variant === 'danger'    && 'bg-red-500 text-white hover:bg-red-600',
        variant === 'ghost'     && 'text-ink-muted hover:text-ink hover:bg-surface-subtle',
        size === 'sm' && 'px-3 py-1.5 text-sm',
        size === 'md' && 'px-4 py-2.5 text-sm',
        size === 'lg' && 'px-6 py-3 text-base',
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}
