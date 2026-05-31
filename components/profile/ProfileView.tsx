'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { MapPin, Calendar, Globe, LogOut, ChevronRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { LevelBlock } from './LevelBlock'
import { BadgesShelf } from './BadgesShelf'
import { type BadgeId } from '@/lib/gamification/badges'

interface Props {
  name: string | null
  email: string
  avatarUrl: string | null
  stats: { trips: number; countries: number; days: number }
  progress?: { xp: number; level: number; pro_unlock_until: string | null; badges: BadgeId[] }
}

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] },
})

export function ProfileView({ name, email, avatarUrl, stats, progress }: Props) {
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
    <div className="px-4 py-8 md:px-8 max-w-lg mx-auto space-y-5">

      {/* Avatar + name */}
      <motion.div {...fadeUp(0)} className="flex flex-col items-center text-center pt-4 pb-2">
        <div className="relative mb-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="w-24 h-24 rounded-full object-cover ring-4 ring-surface shadow-card"
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-brand-300 to-brand-500 flex items-center justify-center ring-4 ring-surface shadow-card">
              <span className="text-2xl font-bold text-white">{initials}</span>
            </div>
          )}
          {/* Online indicator */}
          <span className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 ring-2 ring-surface" />
        </div>
        <h1 className="font-display text-2xl font-bold text-ink">{displayName}</h1>
        <p className="text-sm text-ink-faint mt-0.5">{email}</p>
      </motion.div>

      {/* Stats */}
      <motion.div {...fadeUp(0.07)} className="grid grid-cols-3 gap-3">
        <StatCard icon={MapPin} label="Viajes" value={stats.trips} />
        <StatCard icon={Globe} label="Países" value={stats.countries} />
        <StatCard icon={Calendar} label="Días" value={stats.days} />
      </motion.div>

      {/* Gamification: level + badges */}
      {progress && (
        <>
          <motion.div {...fadeUp(0.10)}>
            <LevelBlock xp={progress.xp} level={progress.level} proUnlockUntil={progress.pro_unlock_until} />
          </motion.div>
          <motion.div {...fadeUp(0.13)}>
            <BadgesShelf earned={progress.badges} />
          </motion.div>
        </>
      )}

      {/* Menu */}
      <motion.div {...fadeUp(0.14)} className="bg-surface rounded-2xl border border-ink/[0.06] overflow-hidden shadow-card">
        <MenuItem label="Cuenta" sublabel={email} />
        <div className="h-px bg-ink/[0.05] mx-4" />
        <MenuItem label="Idioma" sublabel="Español" />
        <div className="h-px bg-ink/[0.05] mx-4" />
        <MenuItem label="Versión" sublabel="1.0.0" hideArrow />
      </motion.div>

      {/* Sign out */}
      <motion.div {...fadeUp(0.21)}>
        <motion.button
          onClick={handleSignOut}
          disabled={signingOut}
          whileTap={{ scale: signingOut ? 1 : 0.97, transition: { duration: 0.1 } }}
          className="w-full flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-surface border border-ink/[0.06] text-red-500 font-semibold text-sm hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors duration-150 disabled:opacity-60 shadow-card"
        >
          {signingOut ? (
            <span className="w-4 h-4 rounded-full border-2 border-red-300 border-t-red-500 animate-spin" />
          ) : (
            <LogOut size={15} />
          )}
          {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </motion.button>
      </motion.div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: number }) {
  return (
    <div className="flex flex-col items-center gap-1.5 bg-surface rounded-2xl border border-ink/[0.06] py-4 px-3 shadow-card">
      <Icon size={16} className="text-brand-400" />
      <span className="font-display text-2xl font-bold text-ink tabular-nums">{value}</span>
      <span className="text-[11px] text-ink-faint font-medium">{label}</span>
    </div>
  )
}

function MenuItem({ label, sublabel, hideArrow }: { label: string; sublabel?: string; hideArrow?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-subtle transition-colors duration-100">
      <div>
        <p className="text-sm font-medium text-ink">{label}</p>
        {sublabel && <p className="text-xs text-ink-faint mt-0.5">{sublabel}</p>}
      </div>
      {!hideArrow && <ChevronRight size={15} className="text-ink-faint" />}
    </div>
  )
}
