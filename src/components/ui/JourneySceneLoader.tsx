'use client'

import dynamic from 'next/dynamic'
import { useJourney } from './use-wide-scene'

// El escritorio no descarga la escena del móvil, ni al revés (ver ActivityGraphLoader)
const JourneyScene = dynamic(() => import('./JourneyScene'), { ssr: false })

export default function JourneySceneLoader() {
  return useJourney() ? <JourneyScene /> : null
}
