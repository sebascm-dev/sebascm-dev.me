'use client'

// Suelo de la portada, debajo de todo lo demás: un solo lienzo para escritorio, tableta y móvil. Se pinta
// por franjas repartidas entre fotogramas, empezando por lo que se ve; la ribera reverdece cuando pasa el
// agua. Encima lleva las briznas que mueve el viento y las sombras de las nubes.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import CloudShadows from './CloudShadows'
import { BLADE_LOOK, createGround, sliceArea, type Ground, type GroundArea, type GroundBox } from './ground'
import HeroGrass, { useLiveGrass } from './HeroGrass'
import { RIVER_PIXEL } from './river-geometry'
import { riverStage, riverVersion, subscribeRiver } from './river-store'
import { offsetBox } from './scene-measure'
import { useHeroMeadow } from './use-hero-meadow'
import { useNight } from './use-night'
import { useWindRustle } from './wind-rustle'
import { registerGrass, type GrassHandle } from './wind-store'

/** Tiempo que se pinta como mucho en cada fotograma, y tamaño de las franjas que lo reparten */
const BUDGET_MS = 5
const SLICE_PIXELS = 12_000
/** Cada cuánto se mira por dónde va el agua: el verde sale despacio, no hace falta más */
const WATCH_MS = 110

interface Frame {
  width: number
  height: number
  quiet: GroundBox[]
  glades: GroundBox[]
}

function measure(hero: HTMLElement): Frame | null {
  if (!hero.offsetWidth || !hero.offsetHeight) return null
  const boxes = (selector: string) =>
    [...hero.querySelectorAll<HTMLElement>(selector)].map((element) => offsetBox(hero, element)).filter((box) => box.width && box.height)
  return {
    width: hero.offsetWidth,
    height: hero.offsetHeight,
    quiet: boxes('[data-ground-quiet]'),
    glades: boxes('[data-hero-pond], [data-journey-nest]'),
  }
}

/** Cambia el tamaño del lienzo sin perder lo pintado, que sigue valiendo: el dibujo está anclado arriba a la izquierda */
function resize(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, cols: number, rows: number) {
  if (canvas.width === cols && canvas.height === rows) return
  const old = document.createElement('canvas')
  old.width = canvas.width
  old.height = canvas.height
  old.getContext('2d')?.drawImage(canvas, 0, 0)
  canvas.width = cols
  canvas.height = rows
  canvas.style.width = `${cols * RIVER_PIXEL}px`
  canvas.style.height = `${rows * RIVER_PIXEL}px`
  ctx.drawImage(old, 0, 0)
}

export default function HeroGround() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const work = useRef<{ key: string; ground: Ground; queue: GroundArea[]; planted: boolean } | null>(null)
  const grass = useRef<GrassHandle | null>(null)
  const [frame, setFrame] = useState<Frame | null>(null)
  const meadow = useHeroMeadow()
  const night = useNight()
  const live = useLiveGrass()
  const river = useSyncExternalStore(subscribeRiver, riverVersion, () => 0)
  useWindRustle(live)

  useEffect(() => {
    const hero = canvasRef.current?.closest<HTMLElement>('#hero')
    if (!hero) return
    const sync = () => {
      const next = measure(hero)
      setFrame((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(hero)
    hero.querySelectorAll('[data-ground-quiet]').forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !frame) return
    const glades = meadow
      ? [...frame.glades, { left: meadow.x - meadow.width * 0.4, top: meadow.y - meadow.height * 0.4, width: meadow.width * 0.8, height: meadow.height * 0.8 }]
      : frame.glades
    const spec = { ...frame, glades, night, bare: live }

    // Si solo ha cambiado el río, no hace falta repintar el resto
    const key = JSON.stringify(spec)
    const stage = river ? riverStage() : null
    if (work.current?.key !== key) {
      const ground = createGround(spec)
      ground.flood(stage?.path ?? null)
      if (stage) ground.advance(stage.front())
      resize(canvas, ctx, ground.cols, ground.rows)
      const slices = sliceArea({ x: 0, y: 0, width: ground.cols, height: ground.rows }, SLICE_PIXELS)
      const hidden = Math.max(0, -canvas.getBoundingClientRect().top) / RIVER_PIXEL
      const first = Math.max(0, slices.findIndex(({ y, height }) => y + height > hidden))
      work.current = { key, ground, queue: [...slices.slice(first), ...slices.slice(0, first)], planted: false }
    } else {
      const dirty = work.current.ground.flood(stage?.path ?? null)
      if (dirty) work.current.queue.push(...sliceArea(dirty, SLICE_PIXELS))
    }
    const current = work.current
    const { ground, queue } = current

    const draw = (area: GroundArea) => {
      const pixels = new ImageData(ground.paint(area), area.width, area.height)
      ctx.putImageData(pixels, area.x, area.y)
      if (current.planted) grass.current?.repaint(area.x, area.y, pixels)
    }
    /** Con el suelo ya pintado se siembra. Lo que hubiera de antes aguanta hasta entonces */
    const plant = () => {
      current.planted = true
      const old = grass.current
      const area = { x: 0, y: 0, width: ground.cols, height: ground.rows }
      grass.current = live ? registerGrass({ area, source: canvas, blades: ground.sprout(), ...BLADE_LOOK }, 'ground', !old) : null
      old?.remove()
    }

    let rafId = 0
    let watched = -Infinity
    const loop = (now: number) => {
      const front = stage?.front() ?? Infinity
      if (stage && queue.length === 0 && (front === Infinity || now - watched > WATCH_MS)) {
        watched = now
        const dirty = ground.advance(front)
        if (dirty) queue.push(...sliceArea(dirty, SLICE_PIXELS))
      }
      const until = performance.now() + BUDGET_MS
      while (queue.length > 0 && performance.now() < until) {
        draw(queue.shift()!)
      }
      if (queue.length === 0 && !current.planted) plant()
      if (queue.length > 0 || front !== Infinity) rafId = window.requestAnimationFrame(loop)
    }
    rafId = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(rafId)
  }, [frame, meadow, night, river, live])

  useEffect(
    () => () => {
      grass.current?.remove()
      grass.current = null
      if (work.current) work.current.planted = false
    },
    []
  )

  return (
    <div aria-hidden="true" className="hero-fade-in pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <canvas ref={canvasRef} data-testid="hero-ground" width={1} height={1} className="absolute left-0 top-0 max-w-none" style={{ imageRendering: 'pixelated' }} />
      <HeroGrass layer="ground" />
      {/* La hierba es oscura: necesita una sombra más cargada que el agua y el prado, que llevan la suya encima */}
      <CloudShadows strength={0.28} />
    </div>
  )
}
