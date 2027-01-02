// El reloj de la escena. Con la ficha de un proyecto delante o la pestaña oculta, el Hero sigue montado
// pero nadie lo ve: sus bucles piden aquí el siguiente fotograma y esperan sin gastar CPU ni GPU.

/** Quién la tiene parada: la ficha que la tapa, la cámara mientras se mueve, o una pestaña en segundo plano */
export type PauseReason = 'plot' | 'camera' | 'hidden'

const reasons = new Set<PauseReason>()
/** Fotogramas pedidos durante la pausa. Llevan número negativo para no chocar con los del navegador */
const waiting = new Map<number, FrameRequestCallback>()
/** Los que ya se han pasado al navegador al reanudar, por si alguien los cancela con su número de aquí */
const resumed = new Map<number, number>()
let nextId = -1
let visibilityBound = false

function bindVisibility() {
  if (visibilityBound || typeof document === 'undefined') return
  visibilityBound = true
  const sync = () => {
    if (document.hidden) pauseScene('hidden')
    else resumeScene('hidden')
  }
  document.addEventListener('visibilitychange', sync)
  if (document.hidden) pauseScene('hidden')
}

export const isScenePaused = () => reasons.size > 0

/** Como `requestAnimationFrame`, pero no corre con la escena en pausa */
export function sceneFrame(callback: FrameRequestCallback): number {
  bindVisibility()
  if (!isScenePaused()) return window.requestAnimationFrame(callback)
  const id = nextId--
  waiting.set(id, callback)
  return id
}

export function cancelSceneFrame(id: number) {
  if (id >= 0) return window.cancelAnimationFrame(id)
  waiting.delete(id)
  const real = resumed.get(id)
  if (real !== undefined) window.cancelAnimationFrame(real)
  resumed.delete(id)
}

export function pauseScene(reason: PauseReason) {
  reasons.add(reason)
}

export function resumeScene(reason: PauseReason) {
  if (!reasons.delete(reason) || isScenePaused()) return
  const callbacks = [...waiting]
  waiting.clear()
  for (const [id, callback] of callbacks) {
    resumed.set(id, window.requestAnimationFrame((now) => {
      resumed.delete(id)
      callback(now)
    }))
  }
}
