'use client'

// Lienzos a pantalla completa para los animales pequeños, uno por altura. Solo anima mientras haya alguno.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { heroCritters, type CritterDepth, type CritterSprite } from './critter-layer'
import { cancelSceneFrame, sceneFrame } from './scene-clock'

const SHADOW_ALPHA = 0.45

/**
 * La tierra va sobre las pozas de proyecto (z-12), el agua bajo los nenúfares (z-25) y lo que
 * flota bajo los patos (z-38); el aire, sobre todo
 */
const DEPTHS: { depth: CritterDepth; className: string }[] = [
  { depth: 'floor', className: 'z-[16]' },
  { depth: 'water', className: 'z-[22]' },
  { depth: 'ground', className: 'z-[30]' },
  { depth: 'air', className: 'z-[45]' },
]

interface Box {
  x: number
  y: number
  side: number
}

const emptySubscribe = () => () => {}

const sheets = new Map<string, HTMLImageElement>()
const silhouettes = new Map<string, HTMLCanvasElement>()

function loadSheet(src: string): HTMLImageElement | null {
  let image = sheets.get(src)
  if (!image) {
    image = new Image()
    image.src = src
    sheets.set(src, image)
  }
  return image.complete && image.naturalWidth > 0 ? image : null
}

/** La hoja en negro, para las sombras. Se calcula una vez; no depende de ctx.filter (Safari) */
function silhouetteOf(src: string, image: HTMLImageElement): HTMLCanvasElement {
  let canvas = silhouettes.get(src)
  if (canvas) return canvas
  canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.drawImage(image, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  silhouettes.set(src, canvas)
  return canvas
}

function paint(ctx: CanvasRenderingContext2D, sprite: CritterSprite, shadow: boolean) {
  const image = loadSheet(sprite.src)
  if (!image || (shadow && !sprite.shadow)) return
  const cell = image.naturalWidth / sprite.frames
  const offset = shadow ? sprite.shadow! : { dx: 0, dy: 0 }

  ctx.save()
  ctx.globalAlpha = shadow ? SHADOW_ALPHA : 1
  ctx.translate(sprite.x + offset.dx, sprite.y + offset.dy)
  ctx.rotate((sprite.angle * Math.PI) / 180)
  ctx.drawImage(
    shadow ? silhouetteOf(sprite.src, image) : image,
    sprite.frame * cell,
    0,
    cell,
    image.naturalHeight,
    -sprite.size / 2,
    -sprite.size / 2,
    sprite.size,
    sprite.size
  )
  ctx.restore()
}

/** Cuadrado que puede haber manchado un sprite, girado y con su sombra */
function boxOf(sprite: CritterSprite): Box {
  const reach = sprite.size * 0.75
  const sx = Math.abs(sprite.shadow?.dx ?? 0)
  const sy = Math.abs(sprite.shadow?.dy ?? 0)
  const side = reach * 2 + Math.max(sx, sy) * 2
  return { x: sprite.x - side / 2, y: sprite.y - side / 2, side }
}

/**
 * Ajusta el lienzo a su tamaño en pantalla y borra solo lo pintado en el fotograma anterior:
 * limpiar tres pantallas enteras cada vez sale caro.
 */
function reset(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, dirty: Box[], width: number, height: number) {
  // Los sprites son pixel-art a escala 2× (imageSmoothingEnabled = false): dpr 1 ahorra 75 % de VRAM sin perder nitidez
  if (width > 0 && height > 0 && (canvas.width !== width || canvas.height !== height)) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = false
  dirty.forEach((box) => ctx.clearRect(box.x, box.y, box.side, box.side))
}

export default function HeroCritters() {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([])

  useEffect(() => {
    const surfaces = DEPTHS.flatMap(({ depth }, i) => {
      const canvas = canvasRefs.current[i]
      const ctx = canvas?.getContext('2d')
      return canvas && ctx
        ? [{ depth, canvas, ctx, dirty: [] as Box[], width: Math.round(canvas.clientWidth), height: Math.round(canvas.clientHeight) }]
        : []
    })
    if (surfaces.length === 0) return

    // Cachea dimensiones con ResizeObserver para evitar leer clientWidth/clientHeight en cada fotograma a 60 fps.
    const syncSizes = () => {
      for (const surface of surfaces) {
        surface.width = Math.round(surface.canvas.clientWidth)
        surface.height = Math.round(surface.canvas.clientHeight)
      }
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSizes) : null
    ro?.observe(surfaces[0].canvas)
    window.addEventListener('resize', syncSizes, { passive: true })

    let rafId = 0
    let last = 0
    const byDepth: Record<CritterDepth, CritterSprite[]> = { floor: [], water: [], ground: [], air: [] }

    const draw = (now: number) => {
      // Con tope: al volver a la pestaña cada animal sigue donde estaba
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      const sprites = heroCritters.step(dt)
      byDepth.floor.length = 0
      byDepth.water.length = 0
      byDepth.ground.length = 0
      byDepth.air.length = 0
      for (const sprite of sprites) {
        byDepth[sprite.layer ?? 'air'].push(sprite)
      }
      for (const surface of surfaces) {
        const own = byDepth[surface.depth]
        if (own.length === 0 && surface.dirty.length === 0) continue
        reset(surface.canvas, surface.ctx, surface.dirty, surface.width, surface.height)
        // Todas las sombras van por debajo de todos los cuerpos
        own.forEach((sprite) => paint(surface.ctx, sprite, true))
        own.forEach((sprite) => paint(surface.ctx, sprite, false))
        surface.dirty = own.map(boxOf)
      }
      rafId = heroCritters.isEmpty ? 0 : sceneFrame(draw)
    }

    const wake = () => {
      if (rafId || heroCritters.isEmpty) return
      last = performance.now()
      rafId = sceneFrame(draw)
    }

    const unsubscribe = heroCritters.subscribe(wake)
    wake()
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', syncSizes)
      unsubscribe()
      cancelSceneFrame(rafId)
    }
  }, [hydrated])

  if (!hydrated) return null

  return createPortal(
    DEPTHS.map(({ depth, className }, i) => (
      <canvas
        key={depth}
        ref={(node) => {
          canvasRefs.current[i] = node
        }}
        width={1}
        height={1}
        data-testid={depth === 'air' ? 'hero-critters' : `hero-critters-${depth}`}
        data-hero-portal=""
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 h-full w-full ${className}`}
      />
    )),
    document.body
  )
}
