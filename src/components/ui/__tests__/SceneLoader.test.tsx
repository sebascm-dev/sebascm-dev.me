import { act, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SceneLoader from '../SceneLoader'
import { isSceneCovered, sceneBusy, sceneReady, scenePieces, type ScenePiece } from '../scene-ready'

const REQUIRED: ScenePiece[] = ['ground', 'grass', 'terrain', 'river', 'pond']
const ALL: ScenePiece[] = [...REQUIRED, 'ducks']

describe('pantalla de carga', () => {
  let host: HTMLDivElement
  let root: Root | null

  /** Como en una carga de verdad: el HTML llega del servidor con la pantalla puesta y React lo adopta */
  const hydrate = async () => {
    // En el servidor no hay documento
    vi.stubGlobal('document', undefined)
    const html = renderToString(<SceneLoader hasActivity />)
    vi.unstubAllGlobals()
    host = document.body.appendChild(document.createElement('div'))
    host.innerHTML = html
    await act(async () => {
      root = hydrateRoot(host, <SceneLoader hasActivity />)
    })
  }
  const state = () => document.querySelector('[data-scene-loader]')?.getAttribute('data-state') ?? null

  beforeEach(() => {
    vi.useFakeTimers()
    ALL.forEach(sceneBusy)
    window.innerWidth = 1440
  })
  afterEach(() => {
    act(() => root?.unmount())
    root = null
    host?.remove()
    vi.useRealTimers()
  })

  it('tapa la escena hasta que están todas las piezas y luego desaparece', async () => {
    await hydrate()
    expect(state()).toBe('up')
    expect(isSceneCovered()).toBe(true)

    await act(async () => {
      REQUIRED.slice(0, -1).forEach(sceneReady)
      await vi.advanceTimersByTimeAsync(1500)
    })
    expect(state()).toBe('up')

    await act(async () => {
      sceneReady('pond')
      await vi.advanceTimersByTimeAsync(20)
    })
    expect(state()).toBe('leaving')
    expect(isSceneCovered()).toBe(false)

    await act(() => vi.advanceTimersByTimeAsync(1200))
    expect(state()).toBeNull()
  })

  it('no retiene la página si alguna pieza no llega', async () => {
    await hydrate()
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(state()).not.toBe('up')
  })

  it('no sale al llegar desde otra página de la web', () => {
    const { container } = render(<SceneLoader hasActivity />)
    expect(container.innerHTML).toBe('')
    expect(isSceneCovered()).toBe(false)
  })

  it('solo espera a lo que se ve en cada pantalla', () => {
    expect(scenePieces(390, false)).toContain('river') // en el móvil el río está siempre
    expect(scenePieces(390, false)).not.toContain('terrain')
    expect(scenePieces(1100, true)).not.toContain('ducks')
    expect(scenePieces(1440, false)).not.toContain('river')
    expect(scenePieces(1440, true)).toEqual(REQUIRED)
  })
})
