import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HeroPond from '../HeroPond'
import { POND_FRAGMENT_SHADER, POND_MAX_RIPPLES, POND_TEXTURE_SRC, POND_VERTEX_SHADER } from '../pond-shader'

const mockPush = vi.fn()
const mockPrefetch = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, prefetch: mockPrefetch }),
}))

function mockReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion') ? reduced : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  mockPush.mockReset()
  mockPrefetch.mockReset()
})

describe('HeroPond', () => {
  it('keeps the static fallback image visible and skips the water WebGL loop when reduced motion is preferred', () => {
    mockReducedMotion(true)
    const { container } = render(<HeroPond />)

    const img = container.querySelector('img')
    expect(img).toHaveAttribute('src', POND_TEXTURE_SRC)
    expect(img).toHaveAttribute('draggable', 'false')
    expect(img?.className).toContain('pointer-events-none')
    // Water WebGL canvas is omitted under reduced motion; the free-roaming duck mounts via portal
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
    expect(screen.getByTestId('hero-duck')).toBeInTheDocument()
    expect(screen.getByTestId('hero-duck-handle')).toHaveAttribute('data-cursor', 'pointer')
    expect(screen.getByTestId('hero-pond')).toBeInTheDocument()
  })

  it('mounts both the water WebGL canvas and the portaled grabbable 3D duck layer when motion is allowed', () => {
    mockReducedMotion(false)
    const { container } = render(<HeroPond />)

    expect(container.querySelector('img')).toHaveAttribute('src', POND_TEXTURE_SRC)
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    expect(screen.getByTestId('hero-duck')).toBeInTheDocument()
    expect(screen.getByTestId('hero-duck-handle')).toBeInTheDocument()
    expect(screen.getByTestId('hero-duck-feeder')).toBeInTheDocument()
    expect(screen.getByTestId('hero-nature-scene')).toBeInTheDocument()
  })

  it('defines valid GLSL uniforms for the water mask and ripple ring buffer', () => {
    expect(POND_VERTEX_SHADER).toContain('aPosition')
    expect(POND_FRAGMENT_SHADER).toContain('uniform sampler2D uPond')
    expect(POND_FRAGMENT_SHADER).toContain('uniform sampler2D uMask')
    expect(POND_FRAGMENT_SHADER).toContain(`uniform vec4 uRipples[${POND_MAX_RIPPLES}]`)
  })

  it('navigates to /login when clicking the stork nest in the tree', () => {
    mockReducedMotion(false)
    render(<HeroPond />)

    const nest = screen.getByTestId('hero-stork-nest')
    fireEvent.pointerDown(nest)
    expect(mockPrefetch).toHaveBeenCalledWith('/login')
    fireEvent.click(nest)
    expect(mockPush).toHaveBeenCalledWith('/login')
  })
})
