'use client'

// La ficha de un proyecto abierta desde el Hero, que se queda montado y en pausa debajo: así, al volver, está
// como se dejó y no hay que pintar el río y el estanque otra vez.

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { pauseScene, resumeScene } from '@/components/ui/scene-clock'
import { land } from './camera'

export default function PlotOverlay({ href, children }: { href: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const overlay = ref.current
    if (!overlay) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Lo de debajo no se ve: tampoco se puede enfocar ni leer
    const covered = [
      document.getElementById('hero'),
      ...[...document.body.children].filter((element) => /^(div|canvas|section)$/i.test(element.tagName) && !element.contains(overlay)),
    ].filter((element): element is HTMLElement => element instanceof HTMLElement && !element.inert)
    covered.forEach((element) => (element.inert = true))
    pauseScene('plot')
    overlay.focus({ preventScroll: true })
    land()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) window.history.back()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      covered.forEach((element) => (element.inert = false))
      resumeScene('plot')
      opener?.focus({ preventScroll: true })
      land()
    }
  }, [])

  return (
    <div ref={ref} tabIndex={-1} data-plot-overlay={href} className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0e1615] outline-none">
      {children}
    </div>
  )
}
