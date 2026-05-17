'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Map, User, Plus } from 'lucide-react'
import { motion } from 'framer-motion'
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
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1], delay: 0.1 }}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-ink/[0.06]"
      style={{ height: 64 }}
    >
      <div className="flex items-center justify-around h-full px-4">
        <NavItem href={navItems[0].href} label={navItems[0].label} icon={navItems[0].icon} active={pathname.startsWith(navItems[0].href)} />

        <button
          onClick={openCreateModal}
          aria-label="Crear viaje"
          className="relative -top-5 flex items-center justify-center w-14 h-14 rounded-full bg-brand-400 text-white shadow-floating transition-transform duration-150 active:scale-95"
        >
          <Plus size={24} strokeWidth={2.5} />
        </button>

        <NavItem href={navItems[1].href} label={navItems[1].label} icon={navItems[1].icon} active={pathname.startsWith(navItems[1].href)} />
      </div>
    </motion.nav>
  )
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: React.ElementType; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'flex flex-col items-center gap-1 px-4 py-1 transition-colors',
        active ? 'text-brand-400' : 'text-ink-faint'
      )}
    >
      <Icon size={22} />
      <span className="text-[10px] font-medium">{label}</span>
    </Link>
  )
}
