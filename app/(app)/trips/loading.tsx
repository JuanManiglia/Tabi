import { Skeleton } from '@/components/ui/Skeleton'

function TripCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden shadow-card" style={{ aspectRatio: '3/4' }}>
      <Skeleton className="w-full h-full rounded-2xl" />
    </div>
  )
}

function HeroTripSkeleton() {
  return (
    <Skeleton className="w-full rounded-2xl" style={{ minHeight: 280 }} />
  )
}

export default function TripsLoading() {
  return (
    <div className="px-4 py-8 md:px-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24 rounded-full" />
          <Skeleton className="h-8 w-40" />
        </div>
        <Skeleton className="h-7 w-28 rounded-xl" />
      </div>

      {/* Hero trip */}
      <HeroTripSkeleton />

      {/* Section label */}
      <div className="space-y-3">
        <Skeleton className="h-3 w-28 rounded-full" />
        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <TripCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  )
}
