import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminPortalReveal, LOGIN_PORTAL_KEY } from '../AdminPortalReveal'

const makePayload = (count = 10) =>
  JSON.stringify({ ts: Date.now(), count, orbitStart: performance.now() - 400 })

describe('AdminPortalReveal', () => {
  beforeEach(() => {
    sessionStorage.clear()
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    })
  })

  afterEach(() => {
    sessionStorage.clear()
  })

  it('keeps portal inactive on normal loads', () => {
    const { container } = render(
      <AdminPortalReveal>
        <div>Panel</div>
      </AdminPortalReveal>
    )

    expect(screen.getByText('Panel')).toBeInTheDocument()
    expect(container.querySelector('.admin-portal-host')).not.toHaveAttribute('data-portal')
    expect(container.querySelectorAll('.admin-portal-stars span')).toHaveLength(0)
  })

  it('continues the orbiting stars, compresses and reveals once after login, then cleans up', () => {
    sessionStorage.setItem(LOGIN_PORTAL_KEY, makePayload(12))

    const { container } = render(
      <AdminPortalReveal>
        <div>Panel</div>
      </AdminPortalReveal>
    )

    const host = container.querySelector('.admin-portal-host')!
    const content = container.querySelector('.admin-portal-content')!
    expect(host).toHaveAttribute('data-portal', 'open')
    expect(container.querySelectorAll('.admin-portal-stars span')).toHaveLength(12)
    expect(sessionStorage.getItem(LOGIN_PORTAL_KEY)).toBeNull()

    content.dispatchEvent(new Event('animationend'))
    expect(host).not.toHaveAttribute('data-portal')
    expect(container.querySelectorAll('.admin-portal-stars span')).toHaveLength(0)
    expect(screen.getByText('Panel')).toBeInTheDocument()
  })

  it('skips the animation when prefers-reduced-motion is enabled', () => {
    sessionStorage.setItem(LOGIN_PORTAL_KEY, makePayload(8))
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    })

    const { container } = render(
      <AdminPortalReveal>
        <div>Panel</div>
      </AdminPortalReveal>
    )

    expect(container.querySelector('.admin-portal-host')).not.toHaveAttribute('data-portal')
    expect(container.querySelectorAll('.admin-portal-stars span')).toHaveLength(0)
    expect(sessionStorage.getItem(LOGIN_PORTAL_KEY)).toBeNull()
  })
})
