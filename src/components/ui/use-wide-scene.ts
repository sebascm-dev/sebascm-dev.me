'use client'

import { useSyncExternalStore } from 'react'
import { JOURNEY_MAX_WIDTH } from './journey-path'
import { SCENE_MIN_WIDTH } from './scene-stage'

const canQuery = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'

function createQuery(media: string) {
  return {
    matches: () => canQuery() && window.matchMedia(media).matches,
    subscribe(onChange: () => void) {
      if (!canQuery()) return () => {}
      const query = window.matchMedia(media)
      query.addEventListener?.('change', onChange)
      return () => query.removeEventListener?.('change', onChange)
    },
  }
}

const wideScene = createQuery(`(min-width: ${SCENE_MIN_WIDTH}px)`)
const journey = createQuery(`(max-width: ${JOURNEY_MAX_WIDTH}px)`)

/**
 * Dice si la pantalla es lo bastante ancha para que la escena de los patos se vea. Lo que queda
 * oculto con CSS no debe seguir simulándose: en un móvil solo gastaría batería.
 */
export function useWideScene(): boolean {
  return useSyncExternalStore(wideScene.subscribe, () => !canQuery() || wideScene.matches(), () => false)
}

/** Dice si toca el recorrido río abajo de móvil y tableta; null hasta saber el ancho */
export function useJourney(): boolean | null {
  return useSyncExternalStore<boolean | null>(journey.subscribe, journey.matches, () => null)
}
