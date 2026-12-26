'use client'

// Con la portada ya tranquila se bajan los paisajes de los proyectos que enseña (unos 50 KB cada uno) y sus
// capturas grandes: al pulsar, la cámara baja a un sitio que ya está pintado.

import { useEffect } from 'react'
import { getImageProps } from 'next/image'
import { AROUND, type GroveTheme } from '@/lib/project-plot'
import { COVER_IMAGE } from './cover-image'

/** Después de la carga, para no quitarle red ni procesador al Hero */
const QUIET_MS = 2500

/** Se guardan: si se soltaran, el navegador podría olvidar lo que ya tenía descomprimido */
const kept = new Map<string, HTMLImageElement>()

function fetchImage(key: string, set: (image: HTMLImageElement) => void) {
  if (kept.has(key)) return
  const image = new Image()
  image.decoding = 'async'
  image.fetchPriority = 'low'
  set(image)
  kept.set(key, image)
  image.decode().catch(() => {})
}

export default function PlotPreload({ plots }: { plots: { theme: GroveTheme; cover?: string }[] }) {
  useEffect(() => {
    // Con ahorro de datos, solo al pulsar
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return
    const load = () => {
      for (const { theme, cover } of plots) {
        const scene = [`plot-${theme}`, `plot-${theme}-front`, `bend-${theme}`, 'plank', 'plank-grain', 'turf'].map((name) => `/images/plots/${name}.webp`)
        for (const src of [...scene, ...AROUND[theme].map((prop) => prop.src)]) fetchImage(src, (image) => (image.src = src))
        if (!cover || matchMedia('(pointer: coarse)').matches) continue
        const { props } = getImageProps({ ...COVER_IMAGE, src: cover, alt: '', fill: true })
        fetchImage(cover, (image) => {
          image.sizes = COVER_IMAGE.sizes
          image.srcset = props.srcSet ?? ''
          image.src = props.src
        })
      }
    }
    const timer = window.setTimeout(load, QUIET_MS)
    return () => window.clearTimeout(timer)
  }, [plots])

  return null
}
