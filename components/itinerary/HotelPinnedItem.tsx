'use client'
import { BedDouble, MapPin, LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type Accommodation } from '@/lib/trips/accommodations'

interface Props {
  accommodation: Accommodation
  dayColor: string
  isCheckOut?: boolean
}

export function HotelPinnedItem({ accommodation: a, dayColor, isCheckOut }: Props) {
  const fmtDate = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

  return (
    <div className="flex items-start gap-3">
      {/* Timeline dot */}
      <div className="flex-shrink-0 pt-3 flex flex-col items-center">
        <div
          className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center shadow-sm ring-[3px] ring-surface"
          style={{ background: dayColor + 'cc' }}
        >
          <BedDouble size={14} className="text-white" />
        </div>
      </div>

      {/* Card */}
      <div className="flex-1 min-w-0 bg-surface rounded-2xl overflow-hidden border border-ink/[0.07] shadow-sm">
        <div className="flex min-h-[80px]">
          {/* Photo or accent bar */}
          {a.photo_url ? (
            <div className="flex-shrink-0 w-[88px] relative overflow-hidden">
              <img src={a.photo_url} alt={a.name} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
              <div className="absolute inset-0 bg-gradient-to-r from-black/10 to-transparent" />
            </div>
          ) : (
            <div className="flex-shrink-0 w-1.5 self-stretch" style={{ background: dayColor + 'aa' }} />
          )}

          <div className="flex-1 min-w-0 px-3.5 py-3 flex flex-col gap-1">
            {/* Badge row */}
            <div className="flex items-center gap-1.5">
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: dayColor + '18', color: dayColor }}
              >
                {isCheckOut
                  ? <><LogOut size={9} /> Check-out hoy</>
                  : <><BedDouble size={9} /> Alojamiento</>
                }
              </span>
              <span className="text-[10px] text-ink-faint/60">
                hasta {fmtDate(a.check_out_date)}
                {a.check_out_time && ` · ${a.check_out_time.slice(0, 5)}`}
              </span>
            </div>

            {/* Name */}
            <p className="text-[14px] font-bold text-ink leading-snug">{a.name}</p>

            {/* Address */}
            {a.address && (
              <div className="flex items-center gap-1">
                <MapPin size={10} className="text-ink-faint flex-shrink-0" />
                {a.lat && a.lng ? (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-ink-faint truncate hover:text-brand-400 transition-colors"
                    onClick={e => e.stopPropagation()}
                  >
                    {a.address}
                  </a>
                ) : (
                  <p className="text-[11px] text-ink-faint truncate">{a.address}</p>
                )}
              </div>
            )}

            {/* Notes */}
            {a.notes && (
              <p className="text-[12px] text-ink-muted leading-relaxed line-clamp-2">{a.notes}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
