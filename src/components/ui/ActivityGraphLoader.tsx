'use client'

import dynamic from 'next/dynamic'
import type { HeroPoint } from '@/lib/github/hero'

// Carga diferida de Recharts (~370 KB) fuera del bundle crítico de la portada:
// el Hero se pinta e hidrata al instante y la gráfica llega en paralelo sin pedir /api/github/activity.
const ActivityGraph = dynamic(() => import('./ActivityGraph'), { ssr: false })

export default function ActivityGraphLoader({
  tooltipEnabled = true,
  initialPoints,
}: {
  tooltipEnabled?: boolean
  initialPoints?: HeroPoint[] | null
}) {
  return <ActivityGraph tooltipEnabled={tooltipEnabled} initialPoints={initialPoints} />
}
