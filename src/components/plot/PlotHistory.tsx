'use client'

// Los botones de atrás y adelante del navegador también mueven la cámara. Next cambia de página en el propio
// aviso (`popstate`), sin dar tiempo a hacer la foto de antes: se le adelanta y se le pasa cuando ya está hecha.

import { useEffect } from 'react'
import { canDive, dive } from './camera'

export default function PlotHistory() {
  useEffect(() => {
    let passing = false
    const onPopState = (event: PopStateEvent) => {
      // En el móvil, deslizar para volver ya trae la animación del sistema
      if (passing || event.hasUAVisualTransition) return
      const open = document.querySelector<HTMLElement>('[data-plot-overlay]')?.dataset.plotOverlay
      const { pathname } = window.location
      const direction = open ? 'out' : 'in'
      const href = open ?? pathname
      if (open ? pathname !== '/' : !pathname.startsWith('/proyectos/')) return
      if (!canDive(href)) return
      event.stopImmediatePropagation()
      dive(direction, href, () => {
        passing = true
        window.dispatchEvent(new PopStateEvent('popstate', { state: event.state }))
        passing = false
      })
    }
    window.addEventListener('popstate', onPopState, true)
    return () => window.removeEventListener('popstate', onPopState, true)
  }, [])

  return null
}
