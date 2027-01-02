'use client'

// Río pixel-art del Hero: agua y orillas son un shader sobre un lienzo a media resolución; piedras, hierba
// y juncos van en un segundo lienzo, que solo se pinta una vez. El río aparece ya hecho, sin abrirse.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { afterPaint, linkProgram, releaseWebGLContext } from './gl-program'
import { groves, noGroves, subscribeGroves } from './grove-store'
import {
  buildRiverField,
  findRiverMouth,
  frameRiverBays,
  frameRiverMouth,
  placeRiverBloom,
  placeRiverDecorations,
  RIVER_PIXEL,
  type RiverClearing,
  type RiverDecoration,
  type RiverPath,
} from './river-geometry'
import { RIVER_FRAGMENT_SHADER, RIVER_MAX_MOUTHS, RIVER_MAX_RIPPLES, RIVER_VERTEX_SHADER } from './river-shader'
import { registerRiver } from './river-store'
import { cancelSceneFrame, sceneFrame } from './scene-clock'
import { isSceneCovered, sceneReady } from './scene-ready'
import { useHeroMeadow } from './use-hero-meadow'

const SHEETS: Record<RiverDecoration['kind'], { src: string; frame?: number }> = {
  // `frame`: lado de cada variante en las que vienen en tira de sprites
  rock: { src: '/images/scene/river-rocks.webp', frame: 24 },
  grass: { src: '/images/scene/grass.webp' },
  reeds: { src: '/images/scene/reeds.webp' },
  cattails: { src: '/images/scene/reeds-bank.webp', frame: 32 },
  flowers: { src: '/images/scene/flowers-bank.webp', frame: 24 },
}
/** Dónde cae la boca respecto al centro del prado, en fracción de su ancho: bajo la comida */
const MOUTH_IN_MEADOW = 0.14
/** Tope a 60 fps: agua fluida en 60 Hz sin duplicar el consumo a 120 Hz */
const FRAME_MS = 1000 / 60
/** Margen (px) que se pinta por encima y por debajo de la pantalla, para que un scroll rápido no lo pille sin agua */
const VIEW_MARGIN = 260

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
  /** Mide varias pantallas (móvil y tableta): en cada fotograma solo se pinta el tramo a la vista */
  tall?: boolean
  /** Cuánto de noche es (0..1), si la luz del agua la tiene que dar el propio shader */
  night?: () => number
  /** Avisa de si el agua se puede pintar (si no, la gráfica conserva su área de siempre) */
  onReady?: (ready: boolean) => void
}

/** Contexto y programa ya compilado: sobreviven a los cambios de cauce y de tamaño */
interface RiverGpu {
  gl: WebGLRenderingContext
  program: WebGLProgram
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

type DecorationImages = Record<RiverDecoration['kind'], HTMLImageElement | null>

let decorationImages: Promise<DecorationImages> | null = null

/** Los dibujos de la orilla se piden una sola vez */
function loadDecorations(): Promise<DecorationImages> {
  return (decorationImages ??= Promise.all(
    Object.entries(SHEETS).map(async ([kind, { src }]) => [kind, await loadImage(src)] as const)
  ).then((loaded) => Object.fromEntries(loaded) as DecorationImages))
}

function drawDecorations(canvas: HTMLCanvasElement, decorations: RiverDecoration[], images: DecorationImages) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  // La sombra va en el propio lienzo: un filtro CSS obligaría a recomponer toda la capa en cada cambio
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowOffsetY = 1.5
  ctx.shadowBlur = 2
  // Vienen ordenadas de arriba abajo, para que lo cercano tape a lo lejano
  for (const item of decorations) {
    const image = images[item.kind]
    const size = Math.round(item.size / RIVER_PIXEL)
    if (!image || size < 1) continue
    const frame = SHEETS[item.kind].frame ?? image.width
    const frames = Math.max(1, Math.floor(image.width / frame))
    ctx.save()
    ctx.translate(Math.round(item.x / RIVER_PIXEL), Math.round(item.y / RIVER_PIXEL))
    ctx.rotate(item.rotation)
    ctx.drawImage(image, (item.variant % frames) * frame, 0, frame, SHEETS[item.kind].frame ?? image.height, -size / 2, -size / 2, size, size)
    ctx.restore()
  }
  ctx.restore()
}

export default function HeroRiver({
  path, clearings, lushAt, width, height, dimmed = false, tall = false, night, onReady,
}: HeroRiverProps) {
  const reducedMotion = useReducedMotion()
  const rootRef = useRef<HTMLDivElement>(null)
  const waterRef = useRef<HTMLCanvasElement>(null)
  const banksRef = useRef<HTMLCanvasElement>(null)
  const ripplesRef = useRef(new Float32Array(RIVER_MAX_RIPPLES * 4))
  const rippleCursorRef = useRef(0)
  const startRef = useRef(0)
  const [gpu, setGpu] = useState<RiverGpu | null>(null)
  const [failed, setFailed] = useState(false)

  // Remansos de los proyectos: el cauce no cambia, solo se ensancha. En el móvil no hay
  const places = useSyncExternalStore(subscribeGroves, tall ? noGroves : groves, noGroves)
  const bays = useMemo(() => places.flatMap(({ bay }) => bay ?? []), [places])
  const field = useMemo(() => buildRiverField(path, width, height, bays), [path, width, height, bays])
  // Boca por la que los patos entran al agua desde el prado; el terreno baja hasta ella
  const meadow = useHeroMeadow()
  const mouth = useMemo(
    () => meadow && findRiverMouth(path, meadow.x + meadow.width * MOUTH_IN_MEADOW, Math.max(50, Math.min(80, meadow.width * 0.19))),
    [path, meadow]
  )
  // Y la playa de la manta de merienda, igual que la suya
  const mouths = useMemo(
    () => [mouth, ...places.map(({ beach }) => beach)].flatMap((at) => at ?? []).slice(0, RIVER_MAX_MOUTHS),
    [mouth, places]
  )
  const decorations = useMemo(() => {
    const all = [...placeRiverDecorations(path, clearings), ...(lushAt ? placeRiverBloom(path, lushAt, clearings) : [])]
    return frameRiverBays(path, bays, mouths.reduce((kept, at) => frameRiverMouth(path, at, kept), all)).sort((a, b) => a.y - b.y)
  }, [path, clearings, lushAt, mouths, bays])

  // El shader se compila una sola vez, aparte de lo demás, para que ni los cambios de tamaño ni la carga esperen por él
  useEffect(() => {
    let cancelled = false
    let owned: RiverGpu | null = null
    const canvas = waterRef.current
    const onLost = (event: Event) => {
      event.preventDefault()
    }
    canvas?.addEventListener('webglcontextlost', onLost)
    void loadDecorations()
    const link = async () => {
      if (!isSceneCovered()) await afterPaint()
      const gl = cancelled ? null : canvas?.getContext('webgl', {
        alpha: true, antialias: false, premultipliedAlpha: false,
        // Si se pinta a trozos, lo demás tiene que conservarse
        preserveDrawingBuffer: tall,
      })
      const program = gl ? await linkProgram(gl, RIVER_VERTEX_SHADER, RIVER_FRAGMENT_SHADER) : null
      if (cancelled) {
        if (gl && program) gl.deleteProgram(program)
        releaseWebGLContext(gl, canvas)
        return
      }
      if (gl && program) {
        owned = { gl, program }
        return setGpu(owned)
      }
      setFailed(true)
      onReady?.(false)
      sceneReady('river')
    }
    void link()
    return () => {
      cancelled = true
      canvas?.removeEventListener('webglcontextlost', onLost)
      if (owned) {
        owned.gl.deleteProgram(owned.program)
        releaseWebGLContext(owned.gl, canvas)
        owned = null
      }
    }
  }, [tall, onReady])

  // Los patos y el terreno consultan este registro para saber por dónde va el agua. Sin WebGL no hay río
  useEffect(() => {
    const element = rootRef.current
    if (!element || failed) return
    return registerRiver({
      element,
      path,
      mouth,
      clearings,
      addRipple: (x, y, strength) => {
        const base = (rippleCursorRef.current++ % RIVER_MAX_RIPPLES) * 4
        ripplesRef.current.set(
          [x / RIVER_PIXEL, y / RIVER_PIXEL, (performance.now() - startRef.current) / 1000, strength],
          base
        )
      },
    })
  }, [path, mouth, clearings, failed])

  useEffect(() => {
    const canvas = waterRef.current
    const banks = banksRef.current
    if (!canvas || !banks || !gpu) return
    const { gl, program } = gpu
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

    gl.uniform1i(gl.getUniformLocation(program, 'uField'), 0)
    gl.uniform2f(gl.getUniformLocation(program, 'uSize'), field.cols, field.rows)
    // Las que falten van a cero, que es «no hay»
    const [spans, spots] = [new Float32Array(RIVER_MAX_MOUTHS * 4), new Float32Array(RIVER_MAX_MOUTHS * 2)]
    mouths.forEach(({ along, reach, normalX, normalY, x, y }, i) => {
      spans.set([along / RIVER_PIXEL, reach / RIVER_PIXEL, normalX, normalY], i * 4)
      spots.set([x / RIVER_PIXEL, y / RIVER_PIXEL], i * 2)
    })
    gl.uniform4fv(gl.getUniformLocation(program, 'uMouths'), spans)
    gl.uniform2fv(gl.getUniformLocation(program, 'uMouthsAt'), spots)
    gl.uniform1f(gl.getUniformLocation(program, 'uSea'), (path.sea?.along ?? 0) / RIVER_PIXEL)
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uNight = gl.getUniformLocation(program, 'uNight')
    const uRipples = gl.getUniformLocation(program, 'uRipples')

    let rafId = 0
    let last = performance.now()
    let cancelled = false
    if (!startRef.current) startRef.current = last

    /** Franja del río a la vista, en filas del lienzo; evita getBoundingClientRect() en cada fotograma */
    let canvasPageTop = canvas.getBoundingClientRect().top + window.scrollY
    const syncTop = () => {
      canvasPageTop = canvas.getBoundingClientRect().top + window.scrollY
    }
    if (tall) window.addEventListener('resize', syncTop, { passive: true })

    const visibleRows = () => {
      const boxTop = canvasPageTop - window.scrollY
      const from = Math.max(0, Math.floor((-boxTop - VIEW_MARGIN) / RIVER_PIXEL))
      const to = Math.min(canvas.height, Math.ceil((window.innerHeight - boxTop + VIEW_MARGIN) / RIVER_PIXEL))
      return to > from ? { from, to } : null
    }

    const render = (now: number, whole = false) => {
      const rows = whole || !tall ? { from: 0, to: canvas.height } : visibleRows()
      if (!rows) return
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, canvas.height - rows.to, canvas.width, rows.to - rows.from)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uTime, (now - startRef.current) / 1000)
      gl.uniform1f(uNight, night?.() ?? 0)
      gl.uniform4fv(uRipples, ripplesRef.current)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    const loop = (now: number) => {
      rafId = sceneFrame(loop)
      if (document.hidden || now - last < FRAME_MS - 3) return
      last = now
      render(now)
    }

    render(last, true)
    onReady?.(true)
    sceneReady('river')
    if (!reducedMotion) rafId = sceneFrame(loop)

    void loadDecorations().then((images) => {
      if (cancelled) return
      drawDecorations(banks, decorations, images)
    })

    return () => {
      cancelled = true
      if (tall) window.removeEventListener('resize', syncTop)
      if (rafId) cancelSceneFrame(rafId)
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
    }
  }, [gpu, field, path, mouths, decorations, reducedMotion, tall, night, onReady])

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
    </div>
  )
}
