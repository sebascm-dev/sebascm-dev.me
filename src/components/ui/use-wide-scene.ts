'use client'

import { useSyncExternalStore } from 'react'
import { SCENE_MIN_WIDTH } from './scene-stage'

const WIDE_QUERY = `(min-width: ${SCENE_MIN_WIDTH}px)`
const canQuery = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'

function subscribe(onChange: () => void) {
  if (!canQuery()) return () => {}
  const query = window.matchMedia(WIDE_QUERY)
  query.addEventListener?.('change', onChange)
  return () => query.removeEventListener?.('change', onChange)
}

/**
 * Dice si la pantalla es lo bastante ancha para que la escena de los patos se vea. Lo que queda
 * oculto con CSS no debe seguir simulándose: en un móvil solo gastaría batería.
 */
export function useWideScene(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !canQuery() || window.matchMedia(WIDE_QUERY).matches,
    () => false
  )
}
