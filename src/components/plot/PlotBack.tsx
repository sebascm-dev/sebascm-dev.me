'use client'

import Link from 'next/link'
import { IconArrowLeft } from '@tabler/icons-react'

/** Vuelve a la portada. Si está debajo, deshace el camino y la cámara sube; si se ha llegado de fuera, navega */
export default function PlotBack({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      prefetch
      className={className}
      onNavigate={(event) => {
        if (!document.querySelector('[data-plot-overlay]')) return
        event.preventDefault()
        window.history.back()
      }}
    >
      <IconArrowLeft size={15} aria-hidden="true" /> Volver al estanque
    </Link>
  )
}
