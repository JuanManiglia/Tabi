'use client'
import { motion } from 'framer-motion'
import { TripCard } from './TripCard'
import { type TripWithStatus } from '@/lib/trips/queries'

const container = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.06,
    },
  },
}

const item = {
  hidden: { opacity: 0, y: 10 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] as [number, number, number, number] } },
}

export function TripGrid({ trips }: { trips: TripWithStatus[] }) {
  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      {trips.map((trip, i) => (
        <motion.div key={trip.id} variants={item}>
          <TripCard trip={trip} priority={i < 3} />
        </motion.div>
      ))}
    </motion.div>
  )
}
