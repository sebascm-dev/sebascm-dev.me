'use client'

// Suelo de la casa de los patos: prado y bajada al río en un solo lienzo, debajo del agua. Vive en el flujo
// del Hero, como el río, así que los dos se desplazan juntos sin depender de JavaScript.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import HeroGrass, { useLiveGrass } from './HeroGrass'
import { plantMeadow } from './meadow-grass'
import { useHeroMeadow } from './use-hero-meadow'
import { riverStage, riverVersion, subscribeRiver } from './river-store'
import { frontPace } from './river-reveal'
import { RIVER_PIXEL } from './river-geometry'
import { composeTerrain, paintTerrain } from './terrain'

/** Si en este tiempo no ha arrancado el agua es que no hay WebGL: se queda solo el prado */
const RIVER_TIMEOUT_MS = 5000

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
    const image = ctx.createImageData(terrain.cols, terrain.rows)

    // La bajada sale a la luz cuando el agua pasa por la boca, de la orilla hacia el prado
    const mouth = stage?.mouth
    const progressAt = (front: number) =>
      !stage || !mouth ? 0
        : front === Infinity ? 1
          : Math.max(0, Math.min(1, (front - mouth.along + mouth.reach) / (frontPace(stage.path.total) * 0.8)))
    let grass: ReturnType<typeof plantMeadow> | null = null
    let drawn = -1
    const draw = () => {
      const progress = progressAt(stage?.front() ?? -Infinity)
      if (progress === drawn) return
      drawn = progress
      composeTerrain(terrain, progress, image.data)
      ctx.putImageData(image, 0, 0)
      grass?.repaint(0, 0, image)
    }
    draw()
    if (live) grass = plantMeadow(image, terrain)
    if (!mouth || drawn >= 1) return () => grass?.remove()

    let rafId = 0
    const started = performance.now()
    const loop = (now: number) => {
      draw()
      if (drawn >= 1) return
      if (stage.front() === -Infinity && now - started > RIVER_TIMEOUT_MS) return
      rafId = window.requestAnimationFrame(loop)
    }
    rafId = window.requestAnimationFrame(loop)
    return () => {
      window.cancelAnimationFrame(rafId)
      grass?.remove()
    }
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
