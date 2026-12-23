'use client'

// Suelo de la casa de los patos: prado y bajada al río en un solo lienzo, debajo del agua. Vive en el flujo
// del Hero, como el río, así que los dos se desplazan juntos sin depender de JavaScript.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import HeroGrass, { useLiveGrass } from './HeroGrass'
import { plantMeadow } from './meadow-grass'
import { useHeroMeadow } from './use-hero-meadow'
import { riverStage, riverVersion, subscribeRiver } from './river-store'
import { RIVER_PIXEL } from './river-geometry'
import { sceneReady } from './scene-ready'
import { paintTerrain } from './terrain'

export default function HeroTerrain() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const meadow = useHeroMeadow()
  const live = useLiveGrass()
  const river = useSyncExternalStore(subscribeRiver, riverVersion, () => 0)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !meadow) return
    const stage = river ? riverStage() : null
    const terrain = paintTerrain(meadow, stage?.path ?? null, stage?.mouth ?? null)
    canvas.width = terrain.cols
    canvas.height = terrain.rows
    canvas.style.width = `${terrain.cols * RIVER_PIXEL}px`
    canvas.style.height = `${terrain.rows * RIVER_PIXEL}px`
    canvas.style.left = `${terrain.left * RIVER_PIXEL}px`
    canvas.style.top = `${terrain.top * RIVER_PIXEL}px`
    const image = new ImageData(terrain.pixels, terrain.cols, terrain.rows)
    ctx.putImageData(image, 0, 0)
    sceneReady('terrain')
    return live ? plantMeadow(image, terrain).remove : undefined
  }, [meadow, river, live])

  if (!meadow) return null
  return (
    <div aria-hidden="true" className="hero-fade-in pointer-events-none absolute inset-0 z-0">
      <canvas
        ref={canvasRef}
        data-testid="hero-terrain"
        className="absolute"
        style={{ imageRendering: 'pixelated' }}
      />
      <HeroGrass layer="meadow" />
    </div>
  )
}
