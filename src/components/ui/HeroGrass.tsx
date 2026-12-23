'use client'

// Lienzo con las briznas de una capa de hierba, del tamaño del Hero. Va encima del dibujo fijo del que nace
// (el suelo o el prado) y debajo de lo demás. Con movimiento reducido o sin WebGL no existe.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { RIVER_PIXEL } from './river-geometry'
import { attachGrass, grassFailed, refreshGrass, subscribeGrass, type GrassLayer } from './wind-store'

/** ¿Hay briznas movidas por el viento, o tiene que pintar cada suelo las suyas fijas? */
export function useLiveGrass(): boolean {
  const failed = useSyncExternalStore(subscribeGrass, grassFailed, () => false)
  return !useReducedMotion() && !failed
}

export default function HeroGrass({ layer }: { layer: GrassLayer }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const live = useLiveGrass()

  useEffect(() => {
    const canvas = canvasRef.current
    const hero = canvas?.closest<HTMLElement>('#hero')
    if (!canvas || !hero) return
    const sync = () => {
      const cols = Math.ceil(hero.offsetWidth / RIVER_PIXEL)
      const rows = Math.ceil(hero.offsetHeight / RIVER_PIXEL)
      if (!cols || !rows || (canvas.width === cols && canvas.height === rows)) return
      canvas.width = cols
      canvas.height = rows
      canvas.style.width = `${cols * RIVER_PIXEL}px`
      canvas.style.height = `${rows * RIVER_PIXEL}px`
      refreshGrass()
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(hero)
    const detach = attachGrass(canvas, layer)
    return () => {
      observer.disconnect()
      detach()
    }
  }, [layer, live])

  if (!live) return null
  return (
    <canvas
      ref={canvasRef}
      data-testid={`hero-grass-${layer}`}
      width={1}
      height={1}
      className="absolute left-0 top-0 max-w-none"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}
