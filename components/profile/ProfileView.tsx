'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { MapPin, Calendar, Globe, LogOut, ChevronRight } from 'lucide-react'
import { motion } from 'framer-motion'

interface Props {
  name: string | null
  email: string
  avatarUrl: string | null
  stats: { trips: number; countries: number; days: number }
}

export function ProfileView({ name, email, avatarUrl, stats }: Props) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  const initials = name
    ? name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : email[0].toUpperCase()

  const displayName = name ?? email.split('@')[0]

  async function handleSignOut() {
    setSigningOut(true)
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="px-4 py-8 md:px-8 max-w-lg mx-auto space-y-6">

      {/* Avatar + name */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col items-center text-center pt-4 pb-2"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-20 h-20 rounded-full object-cover ring-4 ring-surface shadow-card mb-4"
          />
        ) : (
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-brand-300 to-brand-500 flex items-center justify-center ring-4 ring-surface shadow-card mb-4">
            <span className="text-2xl font-bold text-white">{initials}</span>
          </div>
        )}
        <h1 className="font-display text-display-sm font-bold text-ink">{displayName}</h1>
        <p className="text-sm text-ink-faint mt-0.5">{email}</p>
      </motion.div>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.06 }}
        className="grid grid-cols-3 gap-3"
      >
        <StatCard icon={MapPin} label="Viajes" value={stats.trips} />
        <StatCard icon={Globe} label="Países" value={stats.countries} />
        <StatCard icon={Calendar} label="Días" value={stats.days} />
      </motion.div>

      {/* Menu */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.12 }}
        className="bg-surface rounded-2xl border border-ink/[0.06] overflow-hidden"
      >
        <MenuItem label="Cuenta" sublabel={email} />
        <div className="h-px bg-ink/[0.05] mx-4" />
        <MenuItem label="Idioma" sublabel="Español" />
        <div className="h-px bg-ink/[0.05] mx-4" />
        <MenuItem label="Versión" sublabel="1.0.0" hideArrow />
      </motion.div>

      {/* Sign out */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.18 }}
      >
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-surface border border-ink/[0.06] text-red-500 font-semibold text-sm hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors duration-150 disabled:opacity-60"
        >
          {signingOut ? (
            <span className="w-4 h-4 rounded-full border-2 border-red-300 border-t-red-500 animate-spin" />
          ) : (
            <LogOut size={16} />
          )}
          {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </motion.div>

    </div>
  )
}

function StatCard({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: number }) {
  return (
    <div className="flex flex-col items-center gap-1.5 bg-surface rounded-2xl border border-ink/[0.06] py-4 px-3">
      <Icon size={18} className="text-brand-400" />
      <span className="font-display text-xl font-bold text-ink tabular-nums">{value}</span>
      <span className="text-[11px] text-ink-faint font-medium">{label}</span>
    </div>
  )
}

function MenuItem({ label, sublabel, hideArrow }: { label: string; sublabel?: string; hideArrow?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-3.5">
      <div>
        <p className="text-sm font-medium text-ink">{label}</p>
        {sublabel && <p className="text-xs text-ink-faint mt-0.5">{sublabel}</p>}
      </div>
      {!hideArrow && <ChevronRight size={16} className="text-ink-faint" />}
    </div>
  )
}
