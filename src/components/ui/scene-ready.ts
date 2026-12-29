// Qué piezas de la portada están ya pintadas. Cada una avisa al terminar y la pantalla de carga
// (SceneLoader) espera a las que hagan falta en esa pantalla antes de apartarse.

import { JOURNEY_MAX_WIDTH } from './journey-path'
import { SCENE_MIN_WIDTH } from './scene-stage'

export type ScenePiece = 'ground' | 'grass' | 'terrain' | 'river' | 'pond' | 'ducks'

const ready = new Set<ScenePiece>()
const listeners = new Set<() => void>()
const uncoverListeners = new Set<() => void>()
let covered = false

/** La pieza ya está pintada, o se sabe que en este navegador no va a salir */
export function sceneReady(piece: ScenePiece) {
  if (ready.has(piece)) return
  ready.add(piece)
  // Se ve en el panel de rendimiento del navegador: dice qué pieza hace esperar
  performance.mark?.(`escena:${piece}`)
  listeners.forEach((listener) => listener())
}

/** La pieza tiene que volver a pintarse */
export function sceneBusy(piece: ScenePiece) {
  ready.delete(piece)
}

export const isSceneReady = (piece: ScenePiece) => ready.has(piece)

export function onSceneReady(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Piezas que se ven con ese ancho de ventana (los patos entran con fundido suave sin retener la cortina) */
export function scenePieces(width: number, hasActivity: boolean): ScenePiece[] {
  // En móvil y tableta el río no depende de que haya actividad que enseñar
  if (width <= JOURNEY_MAX_WIDTH) return ['ground', 'grass', 'river', 'pond']
  const river: ScenePiece[] = hasActivity ? ['river'] : []
  return width < SCENE_MIN_WIDTH ? ['ground', 'grass', ...river] : ['ground', 'grass', 'terrain', ...river, 'pond']
}

/** Mientras la pantalla de carga tapa la escena se puede pintar sin miramientos: no hay nada que vaya a dar tirones */
export const isSceneCovered = () => covered
export function coverScene(isCovered: boolean) {
  const wasCovered = covered
  covered = isCovered
  if (wasCovered && !isCovered) {
    const waiting = [...uncoverListeners]
    uncoverListeners.clear()
    waiting.forEach((listener) => listener())
  }
}

/** Ejecuta `listener` en cuanto la cortina empieza a abrirse (o de inmediato si no está tapada) */
export function onSceneUncovered(listener: () => void): () => void {
  if (!covered) {
    listener()
    return () => {}
  }
  uncoverListeners.add(listener)
  return () => {
    uncoverListeners.delete(listener)
  }
}
