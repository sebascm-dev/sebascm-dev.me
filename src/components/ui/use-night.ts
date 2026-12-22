'use client'

import { useSyncExternalStore } from 'react'
import { nightAt, sceneHour } from './day-clock'
import { sceneSky } from './scene-sky'

/** Con pasos de 0,05 basta: así el cambio de luz no repinta cada minuto */
function readNight() {
  sceneSky.night = Math.round(nightAt(sceneHour(window.location.search)) * 20) / 20
  return sceneSky.night
}

function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 60_000)
  return () => window.clearInterval(timer)
}

/** Cuánto de noche es ahora (0..1); de paso lo deja en `sceneSky` para los patos */
export function useNight(): number {
  return useSyncExternalStore(subscribe, readNight, () => 0)
}
