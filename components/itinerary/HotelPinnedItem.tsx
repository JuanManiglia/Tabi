'use client'
import { BedDouble, LogOut } from 'lucide-react'
import { type Accommodation } from '@/lib/trips/accommodations'

interface Props {
  accommodation: Accommodation
  dayColor: string
  isCheckOut?: boolean
}

export function HotelPinnedItem({ accommodation: a, isCheckOut }: Props) {
  const fmtDate = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

  return (
    <div className="flex items-stretch gap-3">
      {/* Pinned badge (sits on rail) */}
      <div className="flex-shrink-0 pt-2.5">
        <div
          className="relative z-10 w-10 h-10 rounded-full flex items-center justify-center ring-[3px] ring-surface shadow-sm"
          style={{ background: '#60a5fa' }}
        >
          {isCheckOut
            ? <LogOut size={16} className="text-white" strokeWidth={2.2} />
            : <BedDouble size={16} className="text-white" strokeWidth={2.2} />}
        </div>
      </div>

      <div className="flex-1 min-w-0 py-3 flex items-stretch gap-3 border-b border-ink/[0.06]">
        <div className="flex-1 min-w-0 flex flex-col gap-1 py-0.5">
          <p className="text-[15px] font-semibold text-ink leading-tight line-clamp-2">{a.name}</p>
          <p className="text-[12px] leading-tight">
            <span className="font-medium text-blue-500 dark:text-blue-300">{isCheckOut ? 'Check-out' : 'Alojamiento'}</span>
            <span className="text-ink-faint">
              <span className="text-ink-faint/40 mx-1.5">·</span>
              hasta {fmtDate(a.check_out_date)}
              {a.check_out_time && ` · ${a.check_out_time.slice(0, 5)}`}
            </span>
          </p>
          {a.address && (
            <p className="text-[11.5px] text-ink-muted truncate">
              {a.lat && a.lng ? (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-brand-400 transition-colors"
                  onClick={e => e.stopPropagation()}
                >
                  {a.address}
                </a>
              ) : (
                a.address
              )}
            </p>
          )}
          {a.notes && (
            <p className="text-[12px] text-ink-muted italic leading-snug line-clamp-2">{a.notes}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => a.lat && a.lng && window.open(`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`, '_blank')}
          className="flex-shrink-0 w-[104px] aspect-[4/3] rounded-xl overflow-hidden bg-surface-subtle self-start mt-0.5 transition-[transform] duration-200 active:scale-[0.98]"
          aria-label="Ver en el mapa"
        >
          {a.photo_url ? (
            <img src={a.photo_url} alt={a.name} className="w-full h-full object-cover" loading="lazy" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-blue-500/15">
              <BedDouble size={28} className="text-blue-500 dark:text-blue-300" strokeWidth={1.8} />
            </div>
          )}
        </button>
      </div>
    </div>
  )
}
