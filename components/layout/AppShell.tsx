'use client'
import { usePathname } from 'next/navigation'
import Sidebar from './Sidebar'
import BottomNav from './BottomNav'
import { TripCreateProvider } from '@/lib/context/TripCreateContext'
import { SearchProvider } from '@/lib/context/SearchContext'
import { SearchModal } from '@/components/search/SearchModal'
import { type Tier } from '@/lib/subscriptions/tiers'

interface AppShellProps {
  children: React.ReactNode
  userEmail?: string
  userName?: string
  userAvatar?: string
  tier?: Tier
  proUnlockUntil?: string | null
}

export default function AppShell({ children, userEmail, userName, userAvatar, tier, proUnlockUntil }: AppShellProps) {
  const pathname   = usePathname()
  // Trip detail pages get their own sidebar — hide the app-level chrome
  const isTripPage = /^\/trips\/[^/]+/.test(pathname)

  return (
    <TripCreateProvider>
      <SearchProvider>
        {!isTripPage && (
          <Sidebar
            userEmail={userEmail}
            userName={userName}
            userAvatar={userAvatar}
            tier={tier}
            proUnlockUntil={proUnlockUntil}
          />
        )}
        <div
          className={
            !isTripPage
              ? 'md:pl-[240px] md:pb-0 pb-[calc(64px+var(--tabi-safe-bottom))] pt-[var(--tabi-safe-top)] min-h-screen'
              : 'min-h-screen'
          }
        >
          {children}
        </div>
        {!isTripPage && <BottomNav />}
        <SearchModal />
      </SearchProvider>
    </TripCreateProvider>
  )
}
