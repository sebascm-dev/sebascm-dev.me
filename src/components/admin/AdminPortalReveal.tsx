'use client'

import { useLayoutEffect, useRef } from 'react'
import HeroBackground from '@/components/ui/HeroBackground'

export const LOGIN_PORTAL_KEY = 'sebascm-login-portal'
export const ORBIT_PERIOD_MS = 1450
const PORTAL_MAX_AGE_MS = 15000

export interface LoginPortalPayload {
  ts: number
  count: number
  orbitStart: number
}

/**
 * Envuelve el layout de /admin y, solo justo después de un login exitoso,
 * recoge el anillo de estrellas exactamente en el ángulo donde estaba girando
 * en /login, las comprime en el punto central con /admin ya montado detrás y
 * expande suavemente el portal desvelando la página sin cortes ni esperas.
 */
export function AdminPortalReveal({ children }: { children: React.ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const starsHost = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = host.current
    const panel = content.current
    const stars = starsHost.current
    if (!root || !panel || !stars) return

    let raw: string | null = null
    try {
      raw = sessionStorage.getItem(LOGIN_PORTAL_KEY)
      if (raw) sessionStorage.removeItem(LOGIN_PORTAL_KEY)
    } catch {
      return
    }

    if (!raw) return
    let payload: Partial<LoginPortalPayload>
    try {
      payload = JSON.parse(raw) as Partial<LoginPortalPayload>
    } catch {
      return
    }

    const ts = Number(payload.ts)
    const age = Date.now() - ts
    if (!Number.isFinite(age) || age < 0 || age > PORTAL_MAX_AGE_MS) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const count = Math.max(1, Math.min(Number(payload.count) || 8, 128))
    const orbitStart = Number(payload.orbitStart)
    const elapsed = Number.isFinite(orbitStart) ? Math.max(0, performance.now() - orbitStart) : 0
    const startAngle = ((elapsed % ORBIT_PERIOD_MS) / ORBIT_PERIOD_MS) * 360

    root.style.setProperty('--portal-start-angle', `${startAngle.toFixed(2)}deg`)
    stars.style.setProperty('--count', String(count))

    const fragment = document.createDocumentFragment()
    for (let i = 0; i < count; i++) {
      const theta = (2 * Math.PI * i) / count
      const glyph = document.createElement('span')
      glyph.textContent = '*'
      glyph.style.setProperty('--rx', String(Math.sin(theta)))
      glyph.style.setProperty('--ry', String(-Math.cos(theta)))
      fragment.appendChild(glyph)
    }
    stars.replaceChildren(fragment)
    root.dataset.portal = 'open'

    const finish = () => {
      delete root.dataset.portal
      root.style.removeProperty('--portal-start-angle')
      stars.replaceChildren()
    }
    const onEnd = (event: AnimationEvent) => {
      if (event.target === panel) finish()
    }
    panel.addEventListener('animationend', onEnd)
    const fallback = window.setTimeout(finish, 1250)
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
      <div ref={starsHost} aria-hidden="true" className="admin-portal-stars" />
      <div aria-hidden="true" className="admin-portal-core" />
      <div aria-hidden="true" className="admin-portal-ring" />
    </div>
  )
}
