import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HeroPond from '../HeroPond'
import { POND_FRAGMENT_SHADER, POND_MAX_RIPPLES, POND_TEXTURE_SRC, POND_VERTEX_SHADER } from '../pond-shader'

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
})

describe('HeroPond', () => {
  it('keeps the static fallback image visible and skips the water WebGL loop when reduced motion is preferred', () => {
    mockReducedMotion(true)
    const { container } = render(<HeroPond />)

    const img = container.querySelector('img')
    expect(img).toHaveAttribute('src', POND_TEXTURE_SRC)
    // Only the static duck canvas mounts; the animated water canvas is omitted under reduced motion
    expect(container.querySelectorAll('canvas')).toHaveLength(1)
    expect(screen.getByTestId('hero-duck')).toBeInTheDocument()
    expect(screen.getByTestId('hero-pond')).toBeInTheDocument()
  })

  it('mounts both the water WebGL canvas and the 3D duck layer when motion is allowed', () => {
    mockReducedMotion(false)
    const { container } = render(<HeroPond />)

    expect(container.querySelector('img')).toHaveAttribute('src', POND_TEXTURE_SRC)
    expect(container.querySelectorAll('canvas')).toHaveLength(2)
    expect(screen.getByTestId('hero-duck')).toBeInTheDocument()
  })

  it('defines valid GLSL uniforms for the water mask and ripple ring buffer', () => {
    expect(POND_VERTEX_SHADER).toContain('aPosition')
    expect(POND_FRAGMENT_SHADER).toContain('uniform sampler2D uPond')
    expect(POND_FRAGMENT_SHADER).toContain('uniform sampler2D uMask')
    expect(POND_FRAGMENT_SHADER).toContain(`uniform vec4 uRipples[${POND_MAX_RIPPLES}]`)
  })
})
