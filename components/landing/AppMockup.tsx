// Static visual mockup of the itinerary UI — no real data needed
export function AppMockup() {
  return (
    <div className="relative w-full max-w-[420px] mx-auto select-none" aria-hidden="true">
      {/* Browser chrome */}
      <div className="bg-surface rounded-2xl shadow-[0_32px_80px_rgba(26,23,20,0.18)] overflow-hidden border border-ink/[0.08]">
        {/* Top bar */}
        <div className="bg-surface-subtle px-4 py-2.5 flex items-center gap-2 border-b border-ink/[0.06]">
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-400/60" />
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/60" />
            <span className="w-2.5 h-2.5 rounded-full bg-green-400/60" />
          </div>
          <div className="flex-1 bg-surface rounded-md h-5 mx-4 flex items-center px-2">
            <span className="text-[10px] text-ink-faint truncate">tabi.app/trips/japon-2026</span>
          </div>
        </div>

        {/* App layout */}
        <div className="flex" style={{ height: 340 }}>
          {/* Sidebar */}
          <div className="w-14 bg-surface-muted border-r border-ink/[0.05] flex flex-col items-center py-3 gap-3">
            <div className="w-7 h-7 rounded-lg bg-brand-400/10 flex items-center justify-center">
              <span className="text-[10px]">旅</span>
            </div>
            <div className="mt-2 flex flex-col gap-2 items-center">
              {['📅', '🛏️', '✈️', '❤️', '💰', '👥'].map((e, i) => (
                <div
                  key={i}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] transition-colors ${i === 0 ? 'bg-brand-400/15' : 'hover:bg-surface-subtle'}`}
                >
                  {e}
                </div>
              ))}
            </div>
          </div>

          {/* Itinerary column */}
          <div className="flex-1 overflow-hidden p-3 space-y-2.5">
            <MockDayCard
              day="Día 1 · Tokio"
              color="#ff6b6b"
              places={[
                { icon: '✈️', name: 'Vuelo Madrid–Tokio', time: '10:30', cat: 'transport' },
                { icon: '🏨', name: 'Hotel Shinjuku', time: '18:00', cat: 'hotel' },
              ]}
            />
            <MockDayCard
              day="Día 2 · Tokio"
              color="#7c6af7"
              places={[
                { icon: '⛩️', name: 'Senso-ji Temple', time: '09:00', cat: 'attraction' },
                { icon: '🍣', name: 'Tsukiji Market', time: '12:00', cat: 'food' },
                { icon: '🗼', name: 'Tokyo Skytree', time: '16:00', cat: 'attraction' },
              ]}
            />
            <MockDayCard
              day="Día 3 · Kioto"
              color="#22a77d"
              places={[
                { icon: '🚅', name: 'Shinkansen a Kioto', time: '08:00', cat: 'transport' },
                { icon: '⛩️', name: 'Fushimi Inari', time: '11:00', cat: 'attraction' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Floating cards */}
      <div className="absolute -right-6 top-12 bg-surface rounded-xl shadow-card border border-ink/[0.07] px-3 py-2.5 text-[11px] w-40">
        <p className="font-semibold text-ink text-xs mb-1">Presupuesto</p>
        <div className="flex justify-between text-ink-muted">
          <span>Total</span><span className="font-semibold text-ink">¥ 380,000</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-surface-subtle overflow-hidden">
          <div className="h-full rounded-full bg-brand-400" style={{ width: '67%' }} />
        </div>
        <p className="text-ink-faint mt-1 text-[10px]">67% del presupuesto</p>
      </div>

      <div className="absolute -left-5 bottom-16 bg-surface rounded-xl shadow-card border border-ink/[0.07] px-3 py-2 text-[11px] flex items-center gap-2">
        <span className="w-5 h-5 rounded-full bg-emerald-100 flex items-center justify-center text-[9px]">ML</span>
        <div>
          <p className="font-medium text-ink text-[10px]">María Luna</p>
          <p className="text-ink-faint text-[10px]">Añadió Fushimi Inari</p>
        </div>
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ml-1" />
      </div>
    </div>
  )
}

function MockDayCard({ day, color, places }: {
  day: string
  color: string
  places: Array<{ icon: string; name: string; time: string; cat: string }>
}) {
  return (
    <div className="bg-surface rounded-xl border border-ink/[0.06] overflow-hidden">
      <div className="px-3 py-2 flex items-center gap-2 border-b border-ink/[0.05]">
        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
        <span className="text-[11px] font-semibold text-ink">{day}</span>
      </div>
      <div className="px-3 py-1.5 space-y-1">
        {places.map((p, i) => (
          <div key={i} className="flex items-center gap-2 py-0.5">
            <span className="text-[10px] w-4 text-center">{p.icon}</span>
            <span className="text-[10px] text-ink flex-1 truncate">{p.name}</span>
            <span className="text-[9px] text-ink-faint tabular-nums">{p.time}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
