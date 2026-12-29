import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HeroGround from '../HeroGround'
import type { GroundWorkerRequest, GroundWorkerResponse } from '../ground.worker'
import { measureRiver } from '../river-geometry'
import { registerRiver } from '../river-store'

vi.mock('../HeroGrass', () => ({
  default: () => null,
  useLiveGrass: () => true,
}))
vi.mock('../CloudShadows', () => ({ default: () => null }))
vi.mock('../use-hero-meadow', () => ({ useHeroMeadow: () => null }))
vi.mock('../use-night', () => ({ useNight: () => 0 }))
vi.mock('../wind-rustle', () => ({ useWindRustle: () => {} }))

const registerGrassMock = vi.fn(() => ({ repaint: vi.fn(), remove: vi.fn() }))
vi.mock('../wind-store', () => ({
  registerGrass: () => registerGrassMock(),
}))

class FakeWorker {
  static instances: FakeWorker[] = []
  posted: GroundWorkerRequest[] = []
  onmessage: ((event: MessageEvent<GroundWorkerResponse>) => void) | null = null
  onerror: ((event: ErrorEvent) => void) | null = null

  constructor() {
    FakeWorker.instances.push(this)
  }

  postMessage(request: GroundWorkerRequest) {
    this.posted.push(request)
  }

  emit(response: GroundWorkerResponse) {
    this.onmessage?.({ data: response } as MessageEvent<GroundWorkerResponse>)
  }

  terminate() {}
}

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

class FakeImageData {
  data: Uint8ClampedArray
  width: number
  height: number
  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data
    this.width = width
    this.height = height
  }
}

afterEach(() => {
  FakeWorker.instances = []
  registerGrassMock.mockClear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('HeroGround worker race condition', () => {
  it('pide el lienzo entero y las briznas de nuevo si el río cancela el primer trabajo antes de pintarse', () => {
    vi.stubGlobal('Worker', FakeWorker)
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    vi.stubGlobal('ImageData', FakeImageData)

    const putImageData = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      putImageData,
    } as unknown as CanvasRenderingContext2D)

    const { container } = render(
      <div id="hero">
        <HeroGround />
      </div>
    )
    const hero = container.querySelector<HTMLElement>('#hero')!
    Object.defineProperty(hero, 'offsetWidth', { configurable: true, value: 400 })
    Object.defineProperty(hero, 'offsetHeight', { configurable: true, value: 300 })

    // Re-monta ya con dimensiones válidas (simula vuelta atrás desde /login).
    const { unmount } = render(
      <div
        id="hero"
        ref={(node) => {
          if (!node) return
          Object.defineProperty(node, 'offsetWidth', { configurable: true, value: 400 })
          Object.defineProperty(node, 'offsetHeight', { configurable: true, value: 300 })
        }}
      >
        <HeroGround />
      </div>
    )

    const worker = FakeWorker.instances.at(-1)!
    expect(worker.posted).toHaveLength(1)
    expect(worker.posted[0].needsFull).toBe(true)
    expect(worker.posted[0].needsBlades).toBe(true)

    // El río se registra antes de que vuelva la respuesta del primer trabajo: cancela id=1 y lanza id=2 con la misma key.
    const path = measureRiver([
      { x: 10, y: 120, half: 18 },
      { x: 390, y: 140, half: 18 },
    ])
    let unregister: (() => void) | undefined
    act(() => {
      unregister = registerRiver({
        element: hero,
        path,
        addRipple: () => {},
      })
    })

    expect(worker.posted).toHaveLength(2)
    expect(worker.posted[1].key).toBe(worker.posted[0].key)
    expect(worker.posted[1].needsFull).toBe(true)
    expect(worker.posted[1].needsBlades).toBe(true)

    // Una vez que el trabajo id=2 pinta el lienzo entero y siembra las briznas, una actualización posterior es incremental.
    const req2 = worker.posted[1]
    worker.emit({
      id: req2.id,
      key: req2.key,
      full: true,
      cols: 200,
      rows: 150,
      area: { x: 0, y: 0, width: 200, height: 150 },
      pixels: new Uint8ClampedArray(200 * 150 * 4),
      blades: {
        count: 1,
        roots: new Int16Array(2),
        rests: new Int8Array(2),
        traits: new Uint8Array(2),
        rows: new Uint32Array(151),
      },
    })
    expect(putImageData).toHaveBeenCalledTimes(1)
    expect(registerGrassMock).toHaveBeenCalledTimes(1)

    act(() => {
      unregister?.()
    })
    expect(worker.posted).toHaveLength(3)
    expect(worker.posted[2].needsFull).toBe(false)
    expect(worker.posted[2].needsBlades).toBe(false)

    unmount()
  })
})
