import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminPortalReveal, LOGIN_PORTAL_KEY } from '../AdminPortalReveal'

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
  })

  it('activates the radial portal once right after login and cleans up on animationend', () => {
    sessionStorage.setItem(LOGIN_PORTAL_KEY, String(Date.now()))

    const { container } = render(
      <AdminPortalReveal>
        <div>Panel</div>
      </AdminPortalReveal>
    )

    const host = container.querySelector('.admin-portal-host')!
    const content = container.querySelector('.admin-portal-content')!
    expect(host).toHaveAttribute('data-portal', 'open')
    expect(sessionStorage.getItem(LOGIN_PORTAL_KEY)).toBeNull()

    content.dispatchEvent(new Event('animationend'))
    expect(host).not.toHaveAttribute('data-portal')
    expect(screen.getByText('Panel')).toBeInTheDocument()
  })

  it('skips the animation when prefers-reduced-motion is enabled', () => {
    sessionStorage.setItem(LOGIN_PORTAL_KEY, String(Date.now()))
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
    expect(sessionStorage.getItem(LOGIN_PORTAL_KEY)).toBeNull()
  })
})
