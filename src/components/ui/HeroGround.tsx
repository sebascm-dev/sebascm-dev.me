'use client'

// Suelo de la portada, debajo de todo lo demás: un solo lienzo para escritorio, tableta y móvil. Se pinta
// por franjas repartidas entre fotogramas, empezando por lo que se ve; junto al río es más verde.
// Encima lleva las briznas que mueve el viento y las sombras de las nubes.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import CloudShadows from './CloudShadows'
import { BLADE_LOOK, createGround, sliceArea, type Ground, type GroundArea, type GroundBox } from './ground'
import type { GroundWorkerRequest, GroundWorkerResponse } from './ground.worker'
import HeroGrass, { useLiveGrass } from './HeroGrass'
import { RIVER_PIXEL } from './river-geometry'
import { riverStage, riverVersion, subscribeRiver } from './river-store'
import { cancelSceneFrame, sceneFrame } from './scene-clock'
import { offsetBox } from './scene-measure'
import { isSceneCovered, sceneBusy, sceneReady } from './scene-ready'
import { useHeroMeadow } from './use-hero-meadow'
import { useNight } from './use-night'
import { useWindRustle } from './wind-rustle'
import { registerGrass, type GrassHandle } from './wind-store'

/** Tiempo que se pinta como mucho en cada fotograma en fallback sin Worker */
const BUDGET_MS = 5
const COVERED_BUDGET_MS = 16
const SLICE_PIXELS = 12_000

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
  const workerRef = useRef<Worker | null>(null)
  const jobIdRef = useRef(0)
  // El hilo principal lleva la cuenta real de qué `key` ya llegó a pintarse y sembrarse en este lienzo:
  // si un segundo trabajo (p. ej. al llegar el río tras volver de /login) cancela el primero en vuelo,
  // el worker sabe que debe devolver igualmente el lienzo entero y las briznas.
  const paintedKeyRef = useRef<string | null>(null)
  const plantedKeyRef = useRef<string | null>(null)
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
    if (!live && grass.current) {
      grass.current.remove()
      grass.current = null
      plantedKeyRef.current = null
    }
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
    const plainPath = stage?.path
      ? { vertices: stage.path.vertices, lengths: stage.path.lengths, total: stage.path.total }
      : null

    let cancelled = false
    let rafId = 0

    const runMainThread = () => {
      if (work.current?.key !== key) {
        const ground = createGround(spec)
        ground.flood(stage?.path ?? null)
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

      if (queue.length > 0) sceneBusy('ground')
      const loop = () => {
        const until = performance.now() + (isSceneCovered() ? COVERED_BUDGET_MS : BUDGET_MS)
        while (queue.length > 0 && performance.now() < until) {
          draw(queue.shift()!)
        }
        if (queue.length === 0 && !current.planted) plant()
        if (queue.length > 0) {
          rafId = sceneFrame(loop)
          return
        }
        sceneReady('ground')
        if (!live) sceneReady('grass')
      }
      rafId = sceneFrame(loop)
    }

    // Ejecuta el cálculo puro en un Web Worker para no bloquear la hidratación ni generar Long Tasks
    if (typeof Worker !== 'undefined') {
      try {
        if (!workerRef.current) {
          workerRef.current = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' })
        }
        const worker = workerRef.current
        const id = ++jobIdRef.current
        sceneBusy('ground')
        worker.onmessage = (event: MessageEvent<GroundWorkerResponse>) => {
          if (cancelled || event.data.id !== id) return
          const { key: doneKey, full, cols, rows, area, pixels, blades } = event.data
          resize(canvas, ctx, cols, rows)
          if (area.width > 0 && area.height > 0 && pixels.length > 0) {
            const image = new ImageData(pixels, area.width, area.height)
            ctx.putImageData(image, area.x, area.y)
            if (full) paintedKeyRef.current = doneKey
            if (!blades) grass.current?.repaint(area.x, area.y, image)
          }
          if (blades) {
            const old = grass.current
            const fullArea = { x: 0, y: 0, width: cols, height: rows }
            grass.current = live ? registerGrass({ area: fullArea, source: canvas, blades, ...BLADE_LOOK }, 'ground', !old) : null
            old?.remove()
            plantedKeyRef.current = doneKey
          }
          sceneReady('ground')
          if (!live) sceneReady('grass')
        }
        worker.onerror = () => {
          if (cancelled) return
          workerRef.current?.terminate()
          workerRef.current = null
          runMainThread()
        }
        const request: GroundWorkerRequest = {
          id,
          key,
          spec,
          path: plainPath,
          needsFull: paintedKeyRef.current !== key,
          needsBlades: live && plantedKeyRef.current !== key,
        }
        worker.postMessage(request)
        return () => {
          cancelled = true
          if (rafId) cancelSceneFrame(rafId)
        }
      } catch {
        workerRef.current?.terminate()
        workerRef.current = null
      }
    }

    runMainThread()
    return () => {
      cancelled = true
      if (rafId) cancelSceneFrame(rafId)
    }
  }, [frame, meadow, night, river, live])

  useEffect(
    () => () => {
      workerRef.current?.terminate()
      workerRef.current = null
      paintedKeyRef.current = null
      plantedKeyRef.current = null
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
