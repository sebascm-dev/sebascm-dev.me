// Pozas de proyecto que hay en el césped del escritorio, para que la tortuga no se siente encima y los
// patos las rodeen. En coordenadas del Hero, sin scroll.

import type { GrovePlacement } from './grove-layout'
import type { Tree } from './woods'

const NONE: GrovePlacement[] = []
let current = NONE
const BARE: Tree[] = []
let planted = BARE
const listeners = new Set<() => void>()

export const groves = () => current
export const noGroves = () => NONE
/** Árboles que los acompañan */
export const woods = () => planted
export const noWoods = () => BARE

export function subscribeGroves(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function publishGroves(next: GrovePlacement[], trees: Tree[] = BARE) {
  if (next === current || (next.length === 0 && current.length === 0)) return
  planted = trees.length > 0 ? trees : BARE
  current = next.length > 0 ? next : NONE
  listeners.forEach((listener) => listener())
}
