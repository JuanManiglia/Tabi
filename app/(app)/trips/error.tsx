'use client'

export default function TripsError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="text-center py-16">
      <p className="text-slate-600">Algo salió mal cargando tus viajes.</p>
      <button
        onClick={reset}
        className="mt-4 text-sm text-slate-500 underline hover:text-slate-700"
      >
        Reintentar
      </button>
    </div>
  )
}
