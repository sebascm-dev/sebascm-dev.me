'use client'

// Sombras de nubes que cruzan la escena. Se monta en varias alturas (sobre la hierba, sobre el agua, sobre
// el estanque) para que cada una oscurezca lo suyo: todas siguen el mismo reloj y el mismo plan, así que
// se ven como una sola sombra. Las mueve el compositor: no hay fotogramas en JS.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { cloudSize, paintCloud, planClouds } from './clouds'
import { RIVER_PIXEL } from './river-geometry'
import { useNight } from './use-night'

/** Dibujarlas puede esperar a que la escena esté puesta */
const PAINT_DELAY_MS = 500

const painted = new Map<string, Uint8ClampedArray<ArrayBuffer>>()

function cloudPixels(cols: number, rows: number, shape: number) {
  const key = `${cols}×${rows}·${shape}`
  const pixels = painted.get(key) ?? paintCloud(cols, rows, shape)
  // Solo se guardan las del tamaño de pantalla actual
  if (![...painted.keys()].every((other) => other.startsWith(`${cols}×${rows}·`))) painted.clear()
  painted.set(key, pixels)
  return pixels
}

export default function CloudShadows({ strength, left = 0, top = 0 }: {
  /** Lo que oscurecen a pleno día (0..1) */
  strength: number
  /** Dónde está la capa dentro del Hero, si no lo ocupa entero */
  left?: number
  top?: number
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const night = useNight()
  const [hero, setHero] = useState<{ width: number; height: number } | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const element = rootRef.current?.closest<HTMLElement>('#hero')
    if (!element) return
    const sync = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      setHero((current) => (current?.width === width && current.height === height ? current : { width, height }))
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(element)
    return () => observer.disconnect()
  }, [reducedMotion])

  const plan = useMemo(() => {
    if (!hero?.width || !hero.height) return null
    return { size: cloudSize(hero.width), lanes: planClouds(hero.width, hero.height), width: hero.width }
  }, [hero])

  useEffect(() => {
    const root = rootRef.current
    if (!root || !plan) return
    const canvases = [...root.querySelectorAll('canvas')]
    const { size, lanes, width } = plan
    const animations = canvases.map((canvas, i) => {
      const { seconds, phase } = lanes[i]
      const distance = width + size.width
      const animation = canvas.animate?.(
        [{ transform: `translate3d(${-size.width}px, 0, 0)` }, { transform: `translate3d(${width}px, 0, 0)` }],
        // De píxel de arte en píxel de arte, para que la sombra case con la rejilla del suelo
        { duration: seconds * 1000, iterations: Infinity, easing: `steps(${Math.round(distance / RIVER_PIXEL)})` }
      )
      // Mismo origen de tiempos en todas las capas
      if (animation) animation.startTime = -phase * seconds * 1000
      return animation
    })
    const timer = window.setTimeout(() => {
      canvases.forEach((canvas, i) => {
        const { width: cols, height: rows } = canvas
        canvas.getContext('2d')?.putImageData(new ImageData(cloudPixels(cols, rows, lanes[i].shape), cols, rows), 0, 0)
      })
      setReady(true)
    }, PAINT_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      animations.forEach((animation) => animation?.cancel())
    }
  }, [plan])

  if (reducedMotion) return null
  return (
    <div
      ref={rootRef}
      data-testid="cloud-shadows"
      className="absolute transition-opacity duration-1000"
      // Con la luna las sombras son mucho más tenues
      style={{ left: -left, top: -top, opacity: ready ? strength * (1 - night * 0.65) : 0 }}
    >
      {plan?.lanes.map((lane, i) => (
        <canvas
          key={i}
          width={plan.size.width / RIVER_PIXEL}
          height={plan.size.height / RIVER_PIXEL}
          className="absolute left-0 max-w-none will-change-transform"
          style={{ ...plan.size, top: lane.top, imageRendering: 'pixelated', transform: `translate3d(${-plan.size.width}px, 0, 0)` }}
        />
      ))}
    </div>
  )
}
