export function TripSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden" style={{ aspectRatio: '4/5' }}>
      <div className="skeleton w-full h-full" />
    </div>
  )
}

export function TripGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <TripSkeleton key={i} />
      ))}
    </div>
  )
}

export function HeroTripSkeleton() {
  return (
    <div className="rounded-3xl overflow-hidden" style={{ minHeight: 300 }}>
      <div className="skeleton w-full h-full" style={{ minHeight: 300 }} />
    </div>
  )
}
