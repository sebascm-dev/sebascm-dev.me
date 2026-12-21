'use client'

import { useLayoutEffect, useRef } from 'react'
import HeroBackground from '@/components/ui/HeroBackground'

export const LOGIN_PORTAL_KEY = 'sebascm-login-portal'
const PORTAL_MAX_AGE_MS = 8000

/**
 * Envuelve el layout de /admin y, solo justo después de un login exitoso,
 * expande radialmente el panel desde el punto central luminoso en el que
 * convergieron las estrellas de /login. Activa el atributo `data-portal` en
 * el DOM antes del primer pintado: cero re-renders y cero desmontajes.
 */
export function AdminPortalReveal({ children }: { children: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = host.current
    const panel = content.current
    if (!root || !panel) return

    let raw: string | null = null
    try {
      raw = sessionStorage.getItem(LOGIN_PORTAL_KEY)
      if (raw) sessionStorage.removeItem(LOGIN_PORTAL_KEY)
    } catch {
      return
    }

    if (!raw) return
    const age = Date.now() - Number(raw)
    if (!Number.isFinite(age) || age < 0 || age > PORTAL_MAX_AGE_MS) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    root.dataset.portal = 'open'

    const finish = () => {
      delete root.dataset.portal
    }
    const onEnd = (event: AnimationEvent) => {
      if (event.target === panel) finish()
    }
    panel.addEventListener('animationend', onEnd)
    const fallback = window.setTimeout(finish, 900)
    return () => {
      panel.removeEventListener('animationend', onEnd)
      window.clearTimeout(fallback)
      finish()
    }
  }, [])

  return (
    <div ref={host} className="admin-portal-host">
      <div aria-hidden="true" className="admin-portal-backdrop">
        <HeroBackground />
      </div>
      <div ref={content} className="admin-portal-content">
        {children}
      </div>
      <div aria-hidden="true" className="admin-portal-ring" />
    </div>
  )
}
