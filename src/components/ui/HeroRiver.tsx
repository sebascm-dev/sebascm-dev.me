'use client'

// Río pixel-art del Hero: agua y orillas son un shader sobre un lienzo a media resolución; piedras, hierba
// y juncos van en un segundo lienzo que solo se repinta donde cambia. Al cargar, el agua sale del estanque
// y abre el cauce hacia la izquierda; un tercer lienzo pequeño sigue al frente con las salpicaduras.

import { useEffect, useMemo, useRef } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import {
  buildRiverField,
  findRiverMouth,
  frameRiverMouth,
  placeRiverBloom,
  placeRiverDecorations,
  RIVER_PIXEL,
  type RiverClearing,
  type RiverDecoration,
  type RiverPath,
} from './river-geometry'
import { RIVER_FRAGMENT_SHADER, RIVER_MAX_RIPPLES, RIVER_VERTEX_SHADER } from './river-shader'
import { registerRiver } from './river-store'
import { useHeroMeadow } from './use-hero-meadow'
import {
  chaseFront,
  decorationGrowth,
  frontPace,
  isRevealOver,
  pointAlong,
  popScale,
  revealFront,
  stepSpray,
  type FrontPoint,
  type SprayParticle,
} from './river-reveal'

const ROCKS_SRC = '/images/scene/river-rocks.webp'
const GRASS_SRC = '/images/scene/grass.webp'
const REEDS_SRC = '/images/scene/reeds.webp'
const CATTAILS_SRC = '/images/scene/reeds-bank.webp'
const FLOWERS_SRC = '/images/scene/flowers-bank.webp'
/** Lado de cada variante en las decoraciones que vienen en tira de sprites */
const SHEET_FRAMES: Partial<Record<RiverDecoration['kind'], number>> = { rock: 24, cattails: 32, flowers: 24 }
/** Dónde cae la boca respecto al centro del prado, en fracción de su ancho: bajo la comida */
const MOUTH_IN_MEADOW = 0.14
/** ~30 fps bastan para el agua y ahorran batería */
const FRAME_MS = 32
/** Mientras aparece va a unos 60 fps: a 30 el frente avanzaría a saltos */
const REVEAL_FRAME_MS = 12
/** Margen (px) que se pinta por encima y por debajo de la pantalla, para que un scroll rápido no lo pille sin agua */
const DRIVE_MARGIN = 260
/** Lado del lienzo de salpicaduras, en píxeles de arte */
const SPRAY_SIZE = 180
/** Valor del shader para «el agua ya ha pasado por todas partes» */
const FRONT_DONE = 1e6

/** Avance del agua gobernado desde fuera (el scroll del móvil) en vez de por el reloj */
export interface RiverDrive {
  /** Distancia hasta la que debe haber llegado el agua ahora mismo */
  goal: () => number
  /** Velocidad de referencia (px/s): da escala a la zona agrietada y a la cola turbia */
  pace: number
  /** Cuánto de noche es (0..1) */
  night: () => number
}

interface HeroRiverProps {
  path: RiverPath
  /** Zonas sin piedras ni matas para que se lean los rótulos */
  clearings?: RiverClearing[]
  /** Actividad (0..1) en cada abscisa: hace la orilla más o menos frondosa */
  lushAt?: (x: number) => number
  width: number
  height: number
  /** Atenúa el río mientras se destaca un repositorio en la gráfica */
  dimmed?: boolean
  /** Si se indica, el agua sigue a su meta y solo se pinta el tramo que hay en pantalla */
  drive?: RiverDrive
  /** Avisa de si el agua se está pintando (si no, la gráfica conserva su área de siempre) */
  onReady: (ready: boolean) => void
  /** Distancia (px, río abajo) a la que va el frente del agua; Infinity con el río completo */
  onFront: (front: number) => void
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
}

type DecorationImages = Record<RiverDecoration['kind'], HTMLImageElement | null>

/** Margen alrededor de cada sprite (giro, rebote y sombra) al limpiar solo su zona */
const DECORATION_PAD = 0.85

/**
 * Pinta piedras y matas según lo que haya avanzado el agua. Entre fotogramas solo se rehace el
 * rectángulo de las que están saliendo; con `from` a -Infinity se pinta todo.
 */
function drawDecorations(
  canvas: HTMLCanvasElement,
  decorations: RiverDecoration[],
  images: DecorationImages,
  from: number,
  front: number,
  pace: number
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  let area = { left: 0, top: 0, right: canvas.width, bottom: canvas.height }

  if (from !== -Infinity) {
    area = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (const item of decorations) {
      if (decorationGrowth(item.along, from, pace) >= 1 || decorationGrowth(item.along, front, pace) <= 0) continue
      const pad = item.size * DECORATION_PAD + 6
      area.left = Math.min(area.left, Math.floor((item.x - pad) / RIVER_PIXEL))
      area.top = Math.min(area.top, Math.floor((item.y - pad) / RIVER_PIXEL))
      area.right = Math.max(area.right, Math.ceil((item.x + pad) / RIVER_PIXEL))
      area.bottom = Math.max(area.bottom, Math.ceil((item.y + pad) / RIVER_PIXEL))
    }
    if (area.right <= area.left) return
  }

  ctx.save()
  ctx.beginPath()
  ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top)
  ctx.clip()
  ctx.clearRect(area.left, area.top, area.right - area.left, area.bottom - area.top)
  ctx.imageSmoothingEnabled = false
  // La sombra va en el propio lienzo: un filtro CSS obligaría a recomponer toda la capa en cada cambio
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowOffsetY = 1.5
  ctx.shadowBlur = 2

  // Vienen ordenadas de arriba abajo, para que lo cercano tape a lo lejano
  for (const item of decorations) {
    const image = images[item.kind]
    const size = Math.round((item.size / RIVER_PIXEL) * popScale(decorationGrowth(item.along, front, pace)))
    if (!image || size < 1) continue
    const x = Math.round(item.x / RIVER_PIXEL)
    const y = Math.round(item.y / RIVER_PIXEL)
    const pad = size * DECORATION_PAD + 3
    if (x + pad < area.left || x - pad > area.right || y + pad < area.top || y - pad > area.bottom) continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(item.rotation)
    const frame = SHEET_FRAMES[item.kind]
    if (frame) {
      const frames = Math.max(1, Math.floor(image.width / frame))
      ctx.drawImage(
        image,
        (item.variant % frames) * frame, 0, frame, frame,
        -size / 2, -size / 2, size, size
      )
    } else {
      ctx.drawImage(image, -size / 2, -size / 2, size, size)
    }
    ctx.restore()
  }
  ctx.restore()
}

const CLOD_TONES = ['#4a3521', '#6b4d30', '#8a6540']
const DROP_TONES = ['#c9efe6', '#7fd0c4', '#e9fbf6']

/** Pinta terrones y gotas en un lienzo pequeño que viaja con el frente del agua */
function drawSpray(canvas: HTMLCanvasElement, particles: SprayParticle[], front: FrontPoint | null) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, SPRAY_SIZE, SPRAY_SIZE)
  const anchor = front ?? particles[0]
  if (!anchor) return
  const left = Math.round(anchor.x / RIVER_PIXEL - SPRAY_SIZE / 2)
  const top = Math.round(anchor.y / RIVER_PIXEL - SPRAY_SIZE / 2)
  canvas.style.transform = `translate3d(${left * RIVER_PIXEL}px, ${top * RIVER_PIXEL}px, 0)`

  // Primero todas las sombras, para que ninguna caiga encima de otro terrón
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  for (const p of particles) {
    if (p.z > 2) ctx.fillRect(Math.round(p.x / RIVER_PIXEL) - left, Math.round(p.y / RIVER_PIXEL) - top, p.size, p.size)
  }
  for (const p of particles) {
    const x = Math.round(p.x / RIVER_PIXEL) - left
    const y = Math.round((p.y - p.z) / RIVER_PIXEL) - top
    ctx.fillStyle = (p.kind === 'clod' ? CLOD_TONES : DROP_TONES)[p.tone]
    ctx.fillRect(x, y, p.size, p.size)
    if (p.kind === 'clod' && p.size > 2) {
      ctx.fillStyle = '#a98254'
      ctx.fillRect(x, y, p.size - 1, 1)
    }
  }
}

export default function HeroRiver({
  path, clearings, lushAt, width, height, dimmed = false, drive, onReady, onFront,
}: HeroRiverProps) {
  const reducedMotion = useReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const waterRef = useRef<HTMLCanvasElement>(null)
  const banksRef = useRef<HTMLCanvasElement>(null)
  const sprayRef = useRef<HTMLCanvasElement>(null)
  const ripplesRef = useRef(new Float32Array(RIVER_MAX_RIPPLES * 4))
  const rippleCursorRef = useRef(0)
  const startRef = useRef(0)
  // Segundos de aparición ya vistos: sobreviven a los cambios de tamaño para que no se repita
  const elapsedRef = useRef(0)
  // Sin WebGL se queda en -Infinity: el pato no encuentra agua donde no se pinta
  const frontRef = useRef(-Infinity)

  const field = useMemo(() => buildRiverField(path, width, height), [path, width, height])
  // Boca por la que los patos entran al agua desde el prado; el terreno baja hasta ella
  const meadow = useHeroMeadow()
  const mouth = useMemo(
    () => meadow && findRiverMouth(path, meadow.x + meadow.width * MOUTH_IN_MEADOW, Math.max(50, Math.min(80, meadow.width * 0.19))),
    [path, meadow]
  )
  const decorations = useMemo(() => {
    const all = [...placeRiverDecorations(path, clearings), ...(lushAt ? placeRiverBloom(path, lushAt, clearings) : [])]
    return (mouth ? frameRiverMouth(path, mouth, all) : all).sort((a, b) => a.y - b.y)
  }, [path, clearings, lushAt, mouth])

  // El pato consulta este registro para saber dónde hay agua
  useEffect(() => {
    const element = rootRef.current
    if (!element) return
    return registerRiver({
      element,
      path,
      mouth,
      clearings,
      front: () => frontRef.current,
      addRipple: (x, y, strength) => {
        const base = (rippleCursorRef.current++ % RIVER_MAX_RIPPLES) * 4
        ripplesRef.current.set(
          [x / RIVER_PIXEL, y / RIVER_PIXEL, (performance.now() - startRef.current) / 1000, strength],
          base
        )
      },
    })
  }, [path, mouth, clearings])

  useEffect(() => {
    const canvas = waterRef.current
    const banks = banksRef.current
    const spray = sprayRef.current
    if (!canvas || !banks || !spray) return
    // Con `drive` el lienzo mide varias pantallas: se repinta a trozos y lo demás tiene que conservarse
    const gl = canvas.getContext('webgl', {
      alpha: true, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: Boolean(drive),
    })
    if (!gl) return

    const vertex = compile(gl, gl.VERTEX_SHADER, RIVER_VERTEX_SHADER)
    const fragment = compile(gl, gl.FRAGMENT_SHADER, RIVER_FRAGMENT_SHADER)
    const program = gl.createProgram()
    if (!vertex || !fragment || !program) return
    gl.attachShader(program, vertex)
    gl.attachShader(program, fragment)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, 'aPosition')
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

    // La textura no es potencia de dos: sin repetición ni suavizado
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, field.cols, field.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, field.data)

    const pace = drive?.pace ?? frontPace(path.total)
    gl.uniform1i(gl.getUniformLocation(program, 'uField'), 0)
    gl.uniform2f(gl.getUniformLocation(program, 'uSize'), field.cols, field.rows)
    gl.uniform1f(gl.getUniformLocation(program, 'uPace'), pace / RIVER_PIXEL)
    gl.uniform4f(
      gl.getUniformLocation(program, 'uMouth'),
      (mouth?.along ?? 0) / RIVER_PIXEL, (mouth?.reach ?? 0) / RIVER_PIXEL, mouth?.normalX ?? 0, mouth?.normalY ?? 0
    )
    gl.uniform2f(gl.getUniformLocation(program, 'uMouthAt'), (mouth?.x ?? 0) / RIVER_PIXEL, (mouth?.y ?? 0) / RIVER_PIXEL)
    gl.uniform1f(gl.getUniformLocation(program, 'uSea'), (path.sea?.along ?? 0) / RIVER_PIXEL)
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uFront = gl.getUniformLocation(program, 'uFront')
    const uNight = gl.getUniformLocation(program, 'uNight')
    const uRipples = gl.getUniformLocation(program, 'uRipples')

    let rafId = 0
    let last = performance.now()
    let cancelled = false
    let images: DecorationImages | null = null
    let decoratedFront = -Infinity
    let particles: SprayParticle[] = []
    if (!startRef.current) startRef.current = last
    if (reducedMotion) elapsedRef.current = Infinity

    /** Franja del río a la vista, en filas del lienzo; null si no se ve nada */
    const visibleRows = () => {
      const box = canvas.getBoundingClientRect()
      const from = Math.max(0, Math.floor((-box.top - DRIVE_MARGIN) / RIVER_PIXEL))
      const to = Math.min(canvas.height, Math.ceil((window.innerHeight - box.top + DRIVE_MARGIN) / RIVER_PIXEL))
      return to > from ? { from, to } : null
    }

    const render = (now: number, whole = false) => {
      const front = frontRef.current
      gl.viewport(0, 0, canvas.width, canvas.height)
      if (drive) {
        const rows = whole ? { from: 0, to: canvas.height } : visibleRows()
        if (!rows) return
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(0, canvas.height - rows.to, canvas.width, rows.to - rows.from)
      }
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uTime, (now - startRef.current) / 1000)
      gl.uniform1f(uFront, front === Infinity ? FRONT_DONE : front / RIVER_PIXEL)
      gl.uniform1f(uNight, drive?.night() ?? 0)
      gl.uniform4fv(uRipples, ripplesRef.current)
      gl.drawArrays(gl.TRIANGLES, 0, 6)

      if (images && decoratedFront !== front) {
        drawDecorations(banks, decorations, images, decoratedFront, front, pace)
        decoratedFront = front
      }
    }

    const advance = (dt: number) => {
      if ((drive || isRevealOver(elapsedRef.current)) && frontRef.current === Infinity && particles.length === 0) return
      elapsedRef.current += dt
      const before = frontRef.current
      const front = drive && !reducedMotion
        ? chaseFront(before, drive.goal(), dt, path.total)
        : revealFront(elapsedRef.current, path.total)
      frontRef.current = front
      onFront(front)

      // Solo salpica mientras avanza: parado a la espera del scroll, el frente está en calma
      const point = front > 0 && front > before ? pointAlong(path, front) : null
      const wasEmpty = particles.length === 0
      particles = stepSpray(particles, dt, point, pace, Math.random)
      if (!wasEmpty || particles.length > 0) drawSpray(spray, particles, point)
    }

    const loop = (now: number) => {
      rafId = window.requestAnimationFrame(loop)
      // Durante la aparición va a la frecuencia de la pantalla; después basta con ~30 fps
      const revealing = frontRef.current !== Infinity
      if (document.hidden || now - last < (revealing ? REVEAL_FRAME_MS : FRAME_MS)) return
      // Tope por fotograma: al volver de otra pestaña el agua sigue donde estaba
      advance(Math.min(0.05, Math.max(0, now - last) / 1000))
      last = now
      render(now)
    }

    advance(0)
    render(last, true)
    onReady(true)
    if (!reducedMotion) rafId = window.requestAnimationFrame(loop)

    Promise.all([ROCKS_SRC, GRASS_SRC, REEDS_SRC, CATTAILS_SRC, FLOWERS_SRC].map(loadImage)).then(([rock, grass, reeds, cattails, flowers]) => {
      if (cancelled) return
      images = { rock, grass, reeds, cattails, flowers }
      drawDecorations(banks, decorations, images, -Infinity, frontRef.current, pace)
      decoratedFront = frontRef.current
    })

    return () => {
      cancelled = true
      if (rafId) window.cancelAnimationFrame(rafId)
      spray.getContext('2d')?.clearRect(0, 0, SPRAY_SIZE, SPRAY_SIZE)
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
    }
  }, [field, path, mouth, decorations, reducedMotion, drive, onReady, onFront])

  const layer = 'absolute left-0 top-0 h-full w-full'

  return (
    <div
      ref={rootRef}
      data-testid="hero-river"
      aria-hidden="true"
      className={`pointer-events-none absolute left-0 top-0 transition-opacity duration-300 ${
        dimmed ? 'opacity-35' : 'opacity-100'
      }`}
      style={{ width: field.cols * RIVER_PIXEL, height: field.rows * RIVER_PIXEL }}
    >
      <canvas
        ref={waterRef}
        width={field.cols}
        height={field.rows}
        className={layer}
        style={{ imageRendering: 'pixelated' }}
      />
      <canvas
        ref={banksRef}
        data-river-bank
        width={field.cols}
        height={field.rows}
        className={layer}
        style={{ imageRendering: 'pixelated' }}
      />
      <canvas
        ref={sprayRef}
        data-river-bank
        width={SPRAY_SIZE}
        height={SPRAY_SIZE}
        className="absolute left-0 top-0"
        style={{ width: SPRAY_SIZE * RIVER_PIXEL, height: SPRAY_SIZE * RIVER_PIXEL, imageRendering: 'pixelated' }}
      />
    </div>
  )
}
