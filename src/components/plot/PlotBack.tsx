'use client'

import { returnToHero } from './camera'
import Link from 'next/link'
import { IconArrowLeft } from '@tabler/icons-react'

export default function PlotBack({ className, preview }: { className?: string; preview?: boolean }) {
  if (preview) return <span className={className}><IconArrowLeft size={15} /> Volver al estanque</span>
  return (
    <Link
      href="/"
      prefetch={false}
      className={className}
      onNavigate={(event) => {
        if (!document.querySelector('[data-plot-overlay]')) return
        event.preventDefault()
        returnToHero()
      }}
    >
      <IconArrowLeft size={15} aria-hidden="true" /> Volver al estanque
    </Link>
  )
}
