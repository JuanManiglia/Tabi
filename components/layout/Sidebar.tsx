'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Map, Compass, User, LogOut, PlusCircle, Search, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useTripCreate } from '@/lib/context/TripCreateContext'
import { useSearch } from '@/lib/context/SearchContext'
import { TabiLogo } from '@/components/ui/TabiLogo'
import { type Tier } from '@/lib/subscriptions/tiers'

interface SidebarProps {
  userEmail?: string
  userName?: string
  userAvatar?: string
  tier?: Tier
  proUnlockUntil?: string | null
}

const navItems = [
  { href: '/trips',   label: 'Mis viajes', icon: Map },
  { href: '/explore', label: 'Explorar',   icon: Compass },
  { href: '/profile', label: 'Perfil',     icon: User },
]

export default function Sidebar({ userEmail, userName, userAvatar, tier = 'free', proUnlockUntil }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { openCreateModal } = useTripCreate()
  const { setOpen: openSearch } = useSearch()

  const handleSignOut = async () => {
    await createClient().auth.signOut()
    router.push('/login')
  }

  const initials = userName
    ? userName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : userEmail?.[0]?.toUpperCase() ?? '?'

  return (
    <motion.aside
      initial={{ x: -20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      className="hidden md:flex flex-col fixed left-0 top-0 h-full w-[240px] bg-surface border-r border-ink/[0.06] z-40 py-6"
    >
      {/* Logo */}
      <div className="px-6 mb-8">
        <TabiLogo />
      </div>

      {/* Create button */}
      <div className="px-3 mb-4">
        <button
          onClick={openCreateModal}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-400 text-white text-sm font-semibold rounded-xl shadow-floating hover:bg-brand-500 transition-colors duration-150"
        >
          <PlusCircle size={16} />
          Nuevo viaje
        </button>
      </div>

      {/* Search trigger */}
      <div className="px-3 mb-2">
        <button
          onClick={() => openSearch(true)}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-ink-faint hover:text-ink hover:bg-surface-subtle transition-colors text-sm border border-ink/[0.08]"
        >
          <Search size={14} />
          <span className="flex-1 text-left">Buscar…</span>
          <kbd className="text-[10px] font-mono border border-ink/[0.1] rounded px-1 py-0.5 leading-none">⌘K</kbd>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 space-y-1">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 group',
                isActive
                  ? 'text-brand-400'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-subtle'
              )}
            >
              {isActive && (
                <motion.div
                  layoutId="sidebar-active"
                  className="absolute inset-0 bg-brand-50 rounded-xl"
                  transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                />
              )}
              <Icon size={18} className="relative z-10 flex-shrink-0" />
              <span className="relative z-10">{label}</span>
            </Link>
          )
        })}
      </nav>

      {/* Tier badge / upsell */}
      <TierBadge tier={tier} proUnlockUntil={proUnlockUntil} />

      {/* User + sign out */}
      <div className="px-3 pt-3 border-t border-ink/[0.06]">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl">
          {userAvatar ? (
            <img src={userAvatar} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
              <span className="text-xs font-semibold text-brand-600">{initials}</span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-ink truncate">{userName ?? userEmail}</p>
            {userName && <p className="text-xs text-ink-faint truncate">{userEmail}</p>}
          </div>
          <button
            onClick={handleSignOut}
            className="p-1.5 rounded-lg text-ink-faint hover:text-ink hover:bg-surface-subtle transition-colors"
            aria-label="Cerrar sesión"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </motion.aside>
  )
}

function TierBadge({ tier, proUnlockUntil }: { tier: Tier; proUnlockUntil?: string | null }) {
  const unlockActive = !!proUnlockUntil && new Date(proUnlockUntil) > new Date()
  const effectiveTier: Tier = tier !== 'free' ? tier : unlockActive ? 'pro' : 'free'

  if (effectiveTier === 'free') {
    return (
      <div className="px-3 pt-3">
        <Link
          href="/pricing"
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-brand-400/[0.08] hover:bg-brand-400/[0.14] border border-brand-400/15 transition-colors group"
        >
          <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-brand-400/15 flex items-center justify-center">
            <Sparkles size={13} className="text-brand-400" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-semibold text-ink leading-tight">Desbloquea Pro</p>
            <p className="text-[10.5px] text-ink-faint mt-0.5">desde €4,99/mes · o gratis con logros</p>
          </div>
        </Link>
      </div>
    )
  }

  const isUnlock = tier === 'free' && unlockActive
  const daysLeft = isUnlock && proUnlockUntil
    ? Math.ceil((new Date(proUnlockUntil).getTime() - Date.now()) / 86400000)
    : null

  return (
    <div className="px-3 pt-3">
      <Link
        href="/pricing"
        className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-brand-400/[0.06] hover:bg-brand-400/[0.10] border border-brand-400/15 transition-colors"
      >
        <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-brand-400 flex items-center justify-center">
          <Sparkles size={13} className="text-white" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[12px] font-semibold text-brand-400 leading-tight">
            Tabi {effectiveTier === 'agency' ? 'Agencias' : 'Pro'}
          </p>
          <p className="text-[10.5px] text-ink-faint mt-0.5">
            {isUnlock ? `Activo por logros · ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}` : 'Activo'}
          </p>
        </div>
      </Link>
    </div>
  )
}
