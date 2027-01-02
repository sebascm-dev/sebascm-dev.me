'use client'

// La ficha de un proyecto abierta desde el Hero, que se queda montado y en pausa debajo: así, al volver, está
// como se dejó y no hay que pintar el río y el estanque otra vez.

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { pauseScene, resumeScene } from '@/components/ui/scene-clock'

import { enterProject, land, returnToHero } from './camera'

export default function PlotOverlay({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const overlay = ref.current
    if (!overlay) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const root = document.documentElement
    const previousOverflow = root.style.overflowY
    const heroScroll = window.scrollY
    const stopApproach = enterProject(overlay)
    root.style.overflowY = 'hidden'
    // Lo de debajo no se ve: tampoco se puede enfocar ni leer
    const siblings = new Set<Element>()
    const hero = document.getElementById('hero')
    if (hero) siblings.add(hero)
    for (let node: HTMLElement | null = overlay; node?.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) if (sibling !== node) siblings.add(sibling)
    }
    const covered = [...siblings].filter((element): element is HTMLElement =>
      element instanceof HTMLElement && !element.inert && !element.matches('script, style, link'),
    )
    covered.forEach((element) => (element.inert = true))
    pauseScene('plot')
    overlay.focus({ preventScroll: true })
    land()

    const onKeyDown = (event: KeyboardEvent) => {
      // Si hay un <dialog open> (p. ej. el visor ampliado de la galería), Escape solo cierra ese diálogo.
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
        returnToHero()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      stopApproach?.()
      land()
      document.removeEventListener('keydown', onKeyDown)
      root.style.overflowY = previousOverflow
      covered.forEach((element) => (element.inert = false))
      resumeScene('plot')
      opener?.focus({ preventScroll: true })
      if (window.location.pathname === '/') window.scrollTo({ top: heroScroll, behavior: 'instant' })
    }
  }, [])

  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Ficha del proyecto" data-plot-overlay="" className="fixed inset-0 z-[60] overflow-hidden overscroll-contain bg-[#0e1615] outline-none">
      {children}
    </div>
  )
}
