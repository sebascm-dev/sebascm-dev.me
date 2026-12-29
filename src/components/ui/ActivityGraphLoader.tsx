'use client'

import dynamic from 'next/dynamic'
import type { CompactHeroPoints, HeroPoint } from '@/lib/github/hero'
import { useJourney } from './use-wide-scene'

// Carga diferida del grafo y el río de escritorio fuera del bundle móvil:
// en móvil y tableta el río es otro (JourneyScene).
const ActivityGraph = dynamic(() => import('./ActivityGraph'), { ssr: false })

export default function ActivityGraphLoader({
  tooltipEnabled = true,
  initialPoints,
}: {
  tooltipEnabled?: boolean
  initialPoints?: HeroPoint[] | CompactHeroPoints | null
}) {
  // En móvil y tableta el río es otro (JourneyScene): ni se descarga ActivityGraph
  const journey = useJourney()
  if (journey !== false) return null
  return <ActivityGraph tooltipEnabled={tooltipEnabled} initialPoints={initialPoints} />
}
