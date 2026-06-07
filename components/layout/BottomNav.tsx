'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Map, User, Plus } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'
import { useTripCreate } from '@/lib/context/TripCreateContext'

const navItems = [
  { href: '/trips',   label: 'Viajes',  icon: Map },
  { href: '/profile', label: 'Perfil',  icon: User },
]

export default function BottomNav() {
  const pathname = usePathname()
  const { openCreateModal } = useTripCreate()

  return (
    <motion.nav
      initial={{ y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1], delay: 0.1 }}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-ink/[0.06]"
      style={{
        height: 'calc(64px + var(--tabi-safe-bottom))',
        paddingBottom: 'var(--tabi-safe-bottom)',
      }}
    >
      <div className="flex items-center justify-around h-16 px-4">
        <NavItem
          href={navItems[0].href}
          label={navItems[0].label}
          icon={navItems[0].icon}
          active={pathname.startsWith(navItems[0].href)}
        />

        {/* FAB — elevated above nav */}
        <motion.button
          onClick={openCreateModal}
          aria-label="Crear viaje"
          whileTap={{ scale: 0.92, transition: { duration: 0.1 } }}
          className="relative -top-5 flex items-center justify-center w-14 h-14 rounded-full bg-brand-400 text-white shadow-floating transition-colors duration-150 hover:bg-brand-500"
        >
          <Plus size={24} strokeWidth={2.5} />
        </motion.button>

        <NavItem
          href={navItems[1].href}
          label={navItems[1].label}
          icon={navItems[1].icon}
          active={pathname.startsWith(navItems[1].href)}
        />
      </div>
    </motion.nav>
  )
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ElementType; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'relative flex flex-col items-center gap-1 px-5 py-1.5 transition-colors duration-150',
        active ? 'text-brand-400' : 'text-ink-muted'
      )}
    >
      {/* Active indicator dot */}
      <AnimatePresence>
        {active && (
          <motion.span
            layoutId="nav-indicator"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="absolute -top-0.5 w-1 h-1 rounded-full bg-brand-400"
          />
        )}
      </AnimatePresence>

      <motion.span
        animate={{ scale: active ? 1.05 : 1 }}
        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
      >
        <Icon size={22} strokeWidth={active ? 2.25 : 1.75} />
      </motion.span>
      <span className={cn('text-[10px]', active ? 'font-semibold' : 'font-medium')}>{label}</span>
    </Link>
  )
}
