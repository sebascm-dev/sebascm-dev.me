'use client'

// Caja del prado, compartida por el terreno, el río y la escena de los patos: los tres la leen de aquí
// para que coincidan. En coordenadas del Hero (sin scroll); null por debajo de xl.

import { useSyncExternalStore } from 'react'
import { computeMeadow, SCENE_MIN_WIDTH, type StageBox } from './scene-stage'

let snapshot: StageBox | null = null

/** Borde inferior de los botones. Con offsetTop, que ignora la animación de entrada del texto */
function actionsBottom(): number | null {
  const hero = document.getElementById('hero')
  let element = document.querySelector<HTMLElement>('[data-hero-actions]')
  if (!hero || !element) return null
  let bottom = element.offsetHeight
  while (element && element !== hero) {
    bottom += element.offsetTop
    element = element.offsetParent as HTMLElement | null
  }
  return bottom
}

function getSnapshot(): StageBox | null {
  const width = window.innerWidth
  const next =
    width < SCENE_MIN_WIDTH
      ? null
      : computeMeadow({ viewportWidth: width, viewportHeight: window.innerHeight, actionsBottom: actionsBottom() })
  // Misma referencia si nada cambia: si no, React volvería a pintar sin parar
  if (JSON.stringify(next) !== JSON.stringify(snapshot)) snapshot = next
  return snapshot
}

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange)
  // Las fuentes pueden mover los botones al terminar de cargar
  document.fonts?.ready.then(onChange).catch(() => {})
  return () => window.removeEventListener('resize', onChange)
}

export function useHeroMeadow(): StageBox | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null)
}
