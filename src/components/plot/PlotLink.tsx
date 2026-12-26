'use client'

// Enlace a la ficha de un proyecto desde el Hero: en vez de cambiar de página, baja la cámara hasta su sitio.

import type { ComponentProps } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { canDive, dive, warmUp } from './camera'

export default function PlotLink({ href, onPointerEnter, ...props }: Omit<ComponentProps<typeof Link>, 'href' | 'onNavigate'> & { href: string }) {
  const router = useRouter()
  return (
    <Link
      {...props}
      href={href}
      prefetch
      // El Hero se queda debajo tal y como estaba, también con el scroll del móvil
      scroll={false}
      data-plot-link={href}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        // Con el dedo, tocar ya es pulsar: no hay rato que aprovechar
        if (event.pointerType === 'mouse') warmUp(href)
      }}
      onNavigate={(event) => {
        if (!canDive(href)) return
        event.preventDefault()
        dive('in', href, () => router.push(href, { scroll: false }))
      }}
    />
  )
}
