import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelSceneFrame, isScenePaused, pauseScene, resumeScene, sceneFrame } from '../scene-clock'

let frames: Map<number, FrameRequestCallback>
const paint = () => {
  const due = [...frames.values()]
  frames.clear()
  due.forEach((callback) => callback(0))
}

beforeEach(() => {
  frames = new Map()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => (frames.set(++id, callback), id))
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => frames.delete(frame))
})
afterEach(() => {
  resumeScene('plot')
  resumeScene('camera')
  vi.unstubAllGlobals()
})

describe('el reloj de la escena', () => {
  it('en pausa guarda los fotogramas y los suelta al reanudar', () => {
    const draw = vi.fn()
    pauseScene('plot')
    sceneFrame(draw)
    paint()
    expect(draw).not.toHaveBeenCalled()
    resumeScene('plot')
    paint()
    expect(draw).toHaveBeenCalledOnce()
  })

  it('sigue parada mientras quede alguien que la pare', () => {
    pauseScene('camera')
    pauseScene('plot')
    resumeScene('camera')
    expect(isScenePaused()).toBe(true)
    resumeScene('plot')
    expect(isScenePaused()).toBe(false)
  })

  it('lo cancelado no corre, ni en pausa ni recién reanudado', () => {
    const [during, after] = [vi.fn(), vi.fn()]
    pauseScene('plot')
    cancelSceneFrame(sceneFrame(during))
    const id = sceneFrame(after)
    resumeScene('plot')
    cancelSceneFrame(id)
    paint()
    expect(during).not.toHaveBeenCalled()
    expect(after).not.toHaveBeenCalled()
  })
})
