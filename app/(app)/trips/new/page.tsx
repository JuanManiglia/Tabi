import { redirect } from 'next/navigation'

// The create flow now lives in the multi-step modal (CreateTripModal).
// This route exists only for legacy links; redirect to the dashboard.
export default function NewTripPage() {
  redirect('/trips')
}
