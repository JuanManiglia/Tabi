'use client'
import { usePathname } from 'next/navigation'
import Sidebar from './Sidebar'
import BottomNav from './BottomNav'
import { TripCreateProvider } from '@/lib/context/TripCreateContext'
import { SearchProvider } from '@/lib/context/SearchContext'
import { SearchModal } from '@/components/search/SearchModal'

interface AppShellProps {
  children: React.ReactNode
  userEmail?: string
  userName?: string
  userAvatar?: string
}

export default function AppShell({ children, userEmail, userName, userAvatar }: AppShellProps) {
  const pathname   = usePathname()
  // Trip detail pages get their own sidebar — hide the app-level chrome
  const isTripPage = /^\/trips\/[^/]+/.test(pathname)

  return (
    <TripCreateProvider>
      <SearchProvider>
        {!isTripPage && <Sidebar userEmail={userEmail} userName={userName} userAvatar={userAvatar} />}
        <div className={!isTripPage ? 'md:pl-[240px] pb-[64px] md:pb-0 min-h-screen' : 'min-h-screen'}>
          {children}
        </div>
        {!isTripPage && <BottomNav />}
        <SearchModal />
      </SearchProvider>
    </TripCreateProvider>
  )
}
