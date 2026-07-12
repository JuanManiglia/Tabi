'use client'
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

type ShareSectionProps = {
  tripId: string
  shareToken: string | null
  isPublic: boolean
  toggleAction: (isPublic: boolean) => Promise<void>
}

export function ShareSection({ shareToken, isPublic, toggleAction }: ShareSectionProps) {
  const [enabled, setEnabled] = useState(isPublic)
  const [copied, setCopied] = useState(false)
  const [copiedRecap, setCopiedRecap] = useState(false)
  const [pending, setPending] = useState(false)

  const shareUrl =
    typeof window !== 'undefined' && shareToken
      ? `${window.location.origin}/share/${shareToken}`
      : null
  const recapUrl =
    typeof window !== 'undefined' && shareToken
      ? `${window.location.origin}/recap/${shareToken}`
      : null

  async function handleCopyRecap() {
    if (!recapUrl) return
    await navigator.clipboard.writeText(recapUrl)
    setCopiedRecap(true)
    setTimeout(() => setCopiedRecap(false), 2000)
  }

  async function handleToggle() {
    setPending(true)
    const next = !enabled
    setEnabled(next)
    try {
      await toggleAction(next)
    } catch {
      // revert optimistic update on error
      setEnabled(!next)
    } finally {
      setPending(false)
    }
  }

  async function handleCopy() {
    if (!shareUrl) return
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        Cualquier persona con el enlace puede ver el itinerario (solo lectura).
      </p>

      {/* Toggle row */}
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-ink">Viaje público</span>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          disabled={pending}
          onClick={handleToggle}
          className={[
            'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent',
            'transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-400/30',
            enabled ? 'bg-brand-400' : 'bg-ink/[0.12]',
            pending ? 'opacity-60 cursor-not-allowed' : '',
          ].join(' ')}
        >
          <span
            aria-hidden="true"
            className={[
              'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm',
              'transform transition duration-200 ease-in-out',
              enabled ? 'translate-x-5' : 'translate-x-0',
            ].join(' ')}
          />
        </button>
      </div>

      {/* Share URL — only visible when public and token exists */}
      {enabled && shareUrl && (
        <div className="flex items-center gap-2">
          <input
            readOnly
            value={shareUrl}
            className="flex-1 min-w-0 px-3 py-2 text-xs bg-surface-subtle border border-ink/[0.08] rounded-xl text-ink-muted focus:outline-none truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-ink/[0.08] rounded-xl text-ink hover:bg-surface-subtle transition-colors shrink-0"
          >
            {copied ? (
              <>
                <Check size={13} className="text-brand-400" />
                Copiado
              </>
            ) : (
              <>
                <Copy size={13} />
                Copiar
              </>
            )}
          </button>
        </div>
      )}

      {/* Recap — página pública "así fue el viaje" (ruta, stats, fotos) */}
      {enabled && recapUrl && (
        <div className="flex items-center justify-between gap-3 bg-surface-subtle rounded-xl px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">Recap del viaje ✨</p>
            <p className="text-[11px] text-ink-faint">Resumen visual para compartir: ruta, stats y momentos.</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={recapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 text-xs font-medium bg-surface border border-ink/[0.08] rounded-xl text-ink hover:bg-surface-muted transition-colors"
            >
              Ver
            </a>
            <button
              type="button"
              onClick={handleCopyRecap}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-ink/[0.08] rounded-xl text-ink hover:bg-surface-muted transition-colors"
            >
              {copiedRecap ? <Check size={13} className="text-brand-400" /> : <Copy size={13} />}
              {copiedRecap ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
