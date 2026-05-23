import { Skeleton } from '@/components/ui/Skeleton'

function SidebarSkeleton() {
  return (
    <aside className="hidden md:flex fixed inset-y-0 left-0 w-[240px] flex-col bg-surface border-r border-ink/[0.06] z-30">
      {/* Trip identity */}
      <div className="h-[120px] bg-surface-subtle relative overflow-hidden flex-shrink-0">
        <Skeleton className="absolute inset-0 rounded-none" />
      </div>

      {/* Nav items */}
      <div className="px-2 pt-3 pb-2 space-y-0.5 flex-1">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2.5 px-3 py-2">
            <Skeleton className="w-4 h-4 flex-shrink-0 rounded-md" />
            <Skeleton className="h-3 flex-1" style={{ width: `${55 + (i % 3) * 15}%` }} />
          </div>
        ))}
      </div>

      {/* Day tree */}
      <div className="px-2 pb-3 border-t border-ink/[0.05] pt-3 space-y-1">
        <Skeleton className="h-2.5 w-10 mb-2 rounded-full" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2 px-2 py-1.5">
            <Skeleton className="w-2 h-2 rounded-full flex-shrink-0" />
            <Skeleton className="h-3 flex-1" style={{ width: `${50 + (i % 4) * 12}%` }} />
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="border-t border-ink/[0.05] px-2 py-3">
        <Skeleton className="h-8 w-full rounded-xl" />
      </div>
    </aside>
  )
}

function DayColumnSkeleton({ placesCount }: { placesCount: number }) {
  return (
    <div className="bg-surface rounded-2xl border border-ink/[0.06] shadow-card overflow-hidden">
      {/* Day header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-ink/[0.05]">
        <div className="flex items-center gap-2">
          <Skeleton className="w-2.5 h-2.5 rounded-full" />
          <Skeleton className="h-3.5 w-24" />
        </div>
        <Skeleton className="h-6 w-6 rounded-lg" />
      </div>
      {/* Places */}
      <div className="p-3 space-y-2">
        {Array.from({ length: placesCount }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl bg-surface border border-ink/[0.05]">
            <Skeleton className="w-8 h-8 rounded-xl flex-shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-2.5 w-1/2" />
            </div>
            <Skeleton className="w-6 h-6 rounded-lg flex-shrink-0" />
          </div>
        ))}
        {/* Add place button */}
        <Skeleton className="h-9 w-full rounded-xl opacity-50" />
      </div>
    </div>
  )
}

export default function TripDetailLoading() {
  return (
    <>
      <SidebarSkeleton />

      <div className="md:pl-[240px] min-h-screen bg-surface-muted">
        {/* Hero header */}
        <div className="relative h-[260px] bg-surface-subtle overflow-hidden">
          <Skeleton className="absolute inset-0 rounded-none" />
          {/* Top buttons */}
          <div className="absolute top-4 left-4 md:left-6 right-4 md:right-6 flex items-center justify-between">
            <Skeleton className="w-8 h-8 rounded-full" />
            <div className="flex gap-2">
              <Skeleton className="w-8 h-8 rounded-full" />
              <Skeleton className="w-8 h-8 rounded-full" />
            </div>
          </div>
          {/* Bottom content */}
          <div className="absolute bottom-4 left-4 md:left-6 space-y-2">
            <Skeleton className="h-2.5 w-16 rounded-full opacity-60" />
            <Skeleton className="h-6 w-56 opacity-70" />
            <div className="flex gap-4">
              <Skeleton className="h-2.5 w-20 opacity-60" />
              <Skeleton className="h-2.5 w-28 opacity-60" />
            </div>
          </div>
        </div>

        {/* Content area */}
        <div className="px-4 py-6 md:px-6 md:py-8 pb-24 md:pb-8">
          <div className="flex gap-5 items-start">
            {/* Itinerary column */}
            <div className="w-full md:w-[460px] flex-shrink-0 space-y-4">
              <DayColumnSkeleton placesCount={3} />
              <DayColumnSkeleton placesCount={2} />
              <DayColumnSkeleton placesCount={4} />
            </div>

            {/* Map placeholder (desktop) */}
            <div className="hidden md:block flex-1 min-w-0 sticky top-0 h-screen">
              <Skeleton className="w-full h-full rounded-2xl rounded-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile bottom nav skeleton */}
      <div className="md:hidden fixed bottom-0 inset-x-0 bg-surface border-t border-ink/[0.06] flex px-2 py-2.5 gap-1 z-20">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1.5 px-1">
            <Skeleton className="w-5 h-5 rounded-md" />
            <Skeleton className="h-1.5 w-6 rounded-full" />
          </div>
        ))}
      </div>
    </>
  )
}
