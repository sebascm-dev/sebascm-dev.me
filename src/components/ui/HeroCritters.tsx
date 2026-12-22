'use client'

// Lienzo único a pantalla completa para los animales pequeños. Solo anima mientras haya alguno.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { heroCritters, type CritterSprite } from './critter-layer'

const SHADOW_ALPHA = 0.45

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

/** Ajusta el lienzo a su tamaño en pantalla y lo deja limpio, en píxeles CSS y sin suavizado */
function reset(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const dpr = window.devicePixelRatio || 1
  // clientWidth descuenta la barra de desplazamiento; innerWidth estiraría el dibujo
  const width = Math.round(canvas.clientWidth * dpr)
  const height = Math.round(canvas.clientHeight * dpr)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
}

export default function HeroCritters() {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let rafId = 0
    let last = 0

    const draw = (now: number) => {
      // Con tope: al volver a la pestaña cada animal sigue donde estaba
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      reset(canvas, ctx)
      const sprites = heroCritters.step(dt)
      // Todas las sombras van por debajo de todos los cuerpos
      sprites.forEach((sprite) => paint(ctx, sprite, true))
      sprites.forEach((sprite) => paint(ctx, sprite, false))
      rafId = heroCritters.isEmpty ? 0 : window.requestAnimationFrame(draw)
    }

    const wake = () => {
      if (rafId || heroCritters.isEmpty) return
      last = performance.now()
      rafId = window.requestAnimationFrame(draw)
    }

    const unsubscribe = heroCritters.subscribe(wake)
    wake()
    return () => {
      unsubscribe()
      window.cancelAnimationFrame(rafId)
    }
  }, [hydrated])

  if (!hydrated) return null

  return createPortal(
    <canvas
      ref={canvasRef}
      data-testid="hero-critters"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] h-full w-full"
    />,
    document.body
  )
}
