'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import {
  createEllipticalNavGrid,
  createMaskNavGrid,
  type DuckCrumb,
  type DuckSceneObjects,
  type PondRect,
} from './duck-ai'
import { playBushRustle, playSeedRattle } from './duck-sound'
import HeroDeerLayer from './HeroDeerLayer'
import HeroDuckLayer, { type HeroDuckHandle } from './HeroDuckLayer'
import HeroNatureScene, { type SceneParticle, type WetFootprint } from './HeroNatureScene'
import HeroPondLife from './HeroPondLife'
import HeroTurtle from './HeroTurtle'
import { linkProgram, releaseWebGLContext } from './gl-program'
import { extractPondDepth, loadPondAsset, POND_MASK_SAMPLE_H, POND_MASK_SAMPLE_W } from './pond-assets'
import { registerPondRipples } from './pond-ripples'
import { cancelSceneFrame, isScenePaused, sceneFrame } from './scene-clock'
import { sceneReady } from './scene-ready'
import {
  POND_FRAGMENT_SHADER,
  POND_HEIGHT,
  POND_MASK_SRC,
  POND_MAX_RIPPLES,
  POND_PIXEL_GRID,
  POND_TEXTURE_SRC,
  POND_VERTEX_SHADER,
  POND_WIDTH,
} from './pond-shader'

export interface HeroPondHandle {
  /** Inyecta una onda en coordenadas UV normalizadas (0..1); usada por el cursor y el pato 3D */
  addRipple: (u: number, v: number, strength?: number) => void
}

/** Tope a 60 fps: mantiene la fluidez en 60 Hz y evita quemar GPU a 120 Hz en móviles ProMotion */
const POND_FRAME_MS = 1000 / 60
const IGNORE_CRUMB_SELECTOR =
  'a, button, input, textarea, select, h1, h2, h3, p, span, [role="button"], [data-cursor="pointer"]'

function createTexture(gl: WebGLRenderingContext, unit: number, image: HTMLImageElement): WebGLTexture | null {
  const texture = gl.createTexture()
  if (!texture) return null
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  return texture
}

/** Extrae el canal azul (cuenca profunda navegable) de pond-mask para guiar al pato 3D */
function extractDepthNavGrid(maskImage: HTMLImageElement) {
  const depth = extractPondDepth(maskImage)
  return depth ? createMaskNavGrid(depth, POND_MASK_SAMPLE_W, POND_MASK_SAMPLE_H) : null
}

/**
 * Estanque pixel-art con shader WebGL + escena natural viva del Hero + pato blanco 3D:
 * - Solo mueve los píxeles de agua (piedras y arena permanecen 100 % fijas mediante máscara RGB).
 * - Coordina el comedero interactivo, arbustos con hojas, obstáculos, nenúfares, juncos,
 *   huellas húmedas al salir del agua y migas de pan por doble clic.
 */
const HeroPond = forwardRef<HeroPondHandle>(function HeroPond(_props, ref) {
  const reducedMotion = useReducedMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const duckRef = useRef<HeroDuckHandle>(null)
  const [webglReady, setWebglReady] = useState(false)

  // Geometría reactiva para colocar la escena natural alrededor del Hero y el estanque
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }))
  const [pondRect, setPondRect] = useState<PondRect | null>(null)

  // Efectos vivos de la escena (partículas, huellas húmedas, migas y animaciones de contacto)
  const [rustleTicks, setRustleTicks] = useState<Record<string, number>>({})
  const [feederTick, setFeederTick] = useState(0)
  const [particles, setParticles] = useState<SceneParticle[]>([])
  const [footprints, setFootprints] = useState<WetFootprint[]>([])
  const [crumbs, setCrumbs] = useState<DuckCrumb[]>([])
  const nextFxIdRef = useRef(1)
  const fxTimersRef = useRef(new Set<number>())

  // Ring buffer de ondas (u, v, startTimeSec, strength)
  const ripplesRef = useRef(new Float32Array(POND_MAX_RIPPLES * 4))
  const rippleCursorRef = useRef(0)
  const startTimeRef = useRef(0)
  const lastMoveRippleRef = useRef(0)

  const addRipple = useCallback((u: number, v: number, strength = 1.0) => {
    if (u < 0 || u > 1 || v < 0 || v > 1) return
    const nowSec = (performance.now() - startTimeRef.current) / 1000
    const idx = rippleCursorRef.current % POND_MAX_RIPPLES
    rippleCursorRef.current += 1
    const base = idx * 4
    ripplesRef.current[base] = u
    ripplesRef.current[base + 1] = v
    ripplesRef.current[base + 2] = nowSec
    ripplesRef.current[base + 3] = strength
  }, [])

  const getPondRect = useCallback((): PondRect | null => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return null
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    }
  }, [])

  const spawnParticles = useCallback((x: number, y: number, kind: SceneParticle['kind'], count: number) => {
    const batch: SceneParticle[] = []
    // Corazones y «z» suben; lo demás salta en todas direcciones
    const rising = kind === 'heart' || kind === 'z'
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7
      const speed = kind === 'leaf' ? 22 + Math.random() * 20 : 12 + Math.random() * 16
      batch.push({
        id: nextFxIdRef.current++,
        x,
        y,
        dx: rising ? Math.round((Math.random() - 0.5) * 16) : Math.round(Math.cos(angle) * speed),
        dy: rising
          ? -Math.round(22 + Math.random() * 8)
          : Math.round(Math.sin(angle) * speed - (kind === 'seed' ? 10 : 6)),
        rot: rising ? 0 : Math.round((Math.random() - 0.5) * 260),
        kind,
      })
    }
    const ids = new Set(batch.map((p) => p.id))
    setParticles((prev) => [...prev.slice(-18), ...batch])
    const timer = window.setTimeout(() => {
      fxTimersRef.current.delete(timer)
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)))
    }, rising ? 1500 : 700)
    fxTimersRef.current.add(timer)
  }, [])

  const handleFootprint = useCallback((x: number, y: number, heading: number) => {
    const id = nextFxIdRef.current++
    setFootprints((prev) => [...prev.slice(-12), { id, x, y, heading }])
    const timer = window.setTimeout(() => {
      fxTimersRef.current.delete(timer)
      setFootprints((prev) => prev.filter((fp) => fp.id !== id))
    }, 4500)
    fxTimersRef.current.add(timer)
  }, [])

  const handleBushRustle = useCallback(
    (id: string, x: number, y: number) => {
      setRustleTicks((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }))
      spawnParticles(x, y, 'leaf', 4)
      playBushRustle()
    },
    [spawnParticles]
  )

  const handleEatPeck = useCallback(
    (x: number, y: number) => {
      spawnParticles(x, y, 'seed', 3)
    },
    [spawnParticles]
  )

  const handleSplash = useCallback(
    (x: number, y: number) => {
      spawnParticles(x, y, 'drop', 3)
    },
    [spawnParticles]
  )

  const handleHeart = useCallback(
    (x: number, y: number) => {
      spawnParticles(x, y, 'heart', 1)
    },
    [spawnParticles]
  )

  const handleDream = useCallback(
    (x: number, y: number) => {
      spawnParticles(x, y, 'z', 1)
    },
    [spawnParticles]
  )

  const handleCrumbEaten = useCallback((id: number) => {
    setCrumbs((prev) => prev.filter((c) => c.id !== id))
  }, [])

  const handleFeederClick = useCallback(
    (x: number, y: number) => {
      setFeederTick((t) => t + 1)
      spawnParticles(x, y, 'seed', 5)
      playSeedRattle()
      duckRef.current?.callToFeeder()
    },
    [spawnParticles]
  )

  // Lo que los animales del estanque necesitan saber: los sitios de la escena y dónde hay agua
  const lifeSpotsRef = useRef<DuckSceneObjects | null>(null)
  const navRef = useRef(createEllipticalNavGrid())
  const handleSceneLayout = useCallback((objects: DuckSceneObjects) => {
    lifeSpotsRef.current = objects
    duckRef.current?.setSceneObjects(objects)
  }, [])
  const getLifeSpots = useCallback(() => lifeSpotsRef.current, [])
  const isNavigable = useCallback((u: number, v: number) => navRef.current.isNavigable(u, v), [])

  useImperativeHandle(ref, () => ({ addRipple }), [addRipple])
  useEffect(() => registerPondRipples(addRipple), [addRipple])

  // Sincroniza tamaño del viewport, rect del estanque y doble clic para lanzar migas de pan
  useEffect(() => {
    const syncLayout = () => {
      setViewport((current) =>
        current.width === window.innerWidth && current.height === window.innerHeight
          ? current
          : { width: window.innerWidth, height: window.innerHeight }
      )
      const nextPond = getPondRect()
      setPondRect((current) =>
        current?.left === nextPond?.left &&
        current?.top === nextPond?.top &&
        current?.width === nextPond?.width &&
        current?.height === nextPond?.height
          ? current
          : nextPond
      )
    }
    syncLayout()

    const onDoubleClick = (event: MouseEvent) => {
      if (window.innerWidth < 1280 || isScenePaused()) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('[data-plot-overlay]') || target?.closest(IGNORE_CRUMB_SELECTOR)) return
      const crumb = duckRef.current?.addCrumb(event.clientX, event.clientY)
      if (crumb) {
        setCrumbs((prev) => [...prev.slice(-5), crumb])
        playSeedRattle()
      }
    }

    const ro =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(syncLayout)
        : null
    if (ro && containerRef.current) ro.observe(containerRef.current)

    window.addEventListener('resize', syncLayout, { passive: true })
    window.addEventListener('dblclick', onDoubleClick)

    const timers = fxTimersRef.current
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', syncLayout)
      window.removeEventListener('dblclick', onDoubleClick)
      for (const t of timers) window.clearTimeout(t)
      timers.clear()
    }
  }, [getPondRect])

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    // Sin animación se queda la imagen fija de debajo
    if (reducedMotion || !canvas || !container) return sceneReady('pond')
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      powerPreference: 'low-power',
    })
    if (!gl) return sceneReady('pond')

    let disposed = false
    let rafId = 0
    let visible = true
    let lastDraw = -Infinity
    let textures: WebGLTexture[] = []
    let buffer: WebGLBuffer | null = null
    let program: WebGLProgram | null = null
    let uTime: WebGLUniformLocation | null = null
    let uRipples: WebGLUniformLocation | null = null

    const renderFrame = (now: number) => {
      if (disposed) return
      if (!visible || document.hidden) {
        rafId = 0
        return
      }
      rafId = sceneFrame(renderFrame)
      if (now - lastDraw < POND_FRAME_MS - 3) return
      lastDraw = now
      const elapsedSec = (now - startTimeRef.current) / 1000
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uTime, elapsedSec)
      gl.uniform4fv(uRipples, ripplesRef.current)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    const startLoop = () => {
      if (program && textures.length > 0 && !disposed && visible && !document.hidden && rafId === 0) {
        rafId = sceneFrame(renderFrame)
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelSceneFrame(rafId)
          rafId = 0
        }
      } else {
        startLoop()
      }
    }

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = entries[0]?.isIntersecting ?? true
              if (visible) startLoop()
              else if (rafId) {
                cancelSceneFrame(rafId)
                rafId = 0
              }
            },
            { threshold: 0.01 }
          )
        : null
    observer?.observe(container)
    document.addEventListener('visibilitychange', onVisibilityChange)

    const start = async () => {
      // El programa se compila mientras llegan las imágenes
      const [linked, pondImg, maskImg] = await Promise.all([
        linkProgram(gl, POND_VERTEX_SHADER, POND_FRAGMENT_SHADER),
        loadPondAsset(POND_TEXTURE_SRC),
        loadPondAsset(POND_MASK_SRC),
      ])
      if (disposed) return gl.deleteProgram(linked)
      const nav = extractDepthNavGrid(maskImg)
      if (nav) {
        navRef.current = nav
        duckRef.current?.setNavGrid(nav)
      }
      if (!linked) return
      program = linked
      gl.useProgram(program)

      buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
      const aPosition = gl.getAttribLocation(program, 'aPosition')
      gl.enableVertexAttribArray(aPosition)
      gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0)

      uTime = gl.getUniformLocation(program, 'uTime')
      uRipples = gl.getUniformLocation(program, 'uRipples')
      gl.uniform1i(gl.getUniformLocation(program, 'uPond'), 0)
      gl.uniform1i(gl.getUniformLocation(program, 'uMask'), 1)
      gl.uniform2f(gl.getUniformLocation(program, 'uPixelGrid'), POND_PIXEL_GRID[0], POND_PIXEL_GRID[1])

      for (let i = 0; i < POND_MAX_RIPPLES; i++) {
        ripplesRef.current[i * 4 + 2] = -10
        ripplesRef.current[i * 4 + 3] = 0
      }

      const t0 = createTexture(gl, 0, pondImg)
      const t1 = createTexture(gl, 1, maskImg)
      if (!t0 || !t1) return
      textures = [t0, t1]
      startTimeRef.current = performance.now()
      renderFrame(startTimeRef.current)
      setWebglReady(true)
    }

    start()
      .catch(() => {
        // Mantiene la imagen estática de respaldo sin romper la portada
      })
      .finally(() => {
        if (!disposed) sceneReady('pond')
      })

    return () => {
      disposed = true
      if (rafId) cancelSceneFrame(rafId)
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const tex of textures) gl.deleteTexture(tex)
      if (buffer) gl.deleteBuffer(buffer)
      if (program) gl.deleteProgram(program)
      releaseWebGLContext(gl, canvas)
    }
  }, [reducedMotion])

  const uvFromClient = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0 || rect.height <= 0) return null
    return {
      u: (clientX - rect.left) / rect.width,
      v: (clientY - rect.top) / rect.height,
    }
  }

  return (
    <div
      ref={containerRef}
      data-testid="hero-pond"
      className="relative aspect-[5/4] w-full select-none"
      onDragStart={(event) => event.preventDefault()}
      onPointerMove={(event) => {
        const uv = uvFromClient(event.clientX, event.clientY)
        if (!uv) return
        const now = performance.now()
        if (now - lastMoveRippleRef.current < 180) return
        lastMoveRippleRef.current = now
        addRipple(uv.u, uv.v, 0.72)
      }}
      onPointerDown={(event) => {
        const uv = uvFromClient(event.clientX, event.clientY)
        if (!uv) return
        addRipple(uv.u, uv.v, 1.15)
        duckRef.current?.handlePondClick(event.clientX, event.clientY)
      }}
    >
      {/* Halo ambiental muy sutil bajo el agua para integrarlo en el fondo oscuro (sin blur-2xl en GPU móvil) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[8%_4%_4%_6%] rounded-full"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(34, 211, 238, 0.11) 0%, transparent 72%)',
        }}
      />

      {/* Respaldo estático inmediato (y fallback si WebGL no está disponible o hay reduced-motion) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={POND_TEXTURE_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={POND_WIDTH}
        height={POND_HEIGHT}
        decoding="async"
        className={`pointer-events-none relative block h-full w-full object-contain transition-opacity duration-300 ${
          webglReady && !reducedMotion ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Canvas WebGL con shader de agua (en móvil usa media resolución: sigue siendo 2× la rejilla pixel-art) */}
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          width={viewport.width < 1024 ? POND_WIDTH / 2 : POND_WIDTH}
          height={viewport.width < 1024 ? POND_HEIGHT / 2 : POND_HEIGHT}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-300 ${
            webglReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Escena natural pixel-art alrededor del Hero (comedero, árbol, arbustos, rocas, nenúfares, huellas y migas) */}
      <HeroNatureScene
        viewport={viewport}
        pondRect={pondRect}
        rustleTicks={rustleTicks}
        feederTick={feederTick}
        particles={particles}
        footprints={footprints}
        crumbs={crumbs}
        onSceneLayout={handleSceneLayout}
        onFeederClick={handleFeederClick}
        onBushClick={handleBushRustle}
      />

      {/* Peces, rana, gorrión y mariposas (no pinta nada: los entrega a HeroCritters) */}
      <HeroPondLife
        getPondRect={getPondRect}
        getSpots={getLifeSpots}
        isNavigable={isNavigable}
        onRipple={addRipple}
        onSplash={handleSplash}
      />

      {/* La tortuga que vive junto a la roca del arroyo */}
      <HeroTurtle getSpots={getLifeSpots} onDream={handleDream} />

      {/* De vez en cuando, un ciervo que viene a beber, solo o con su cría */}
      <HeroDeerLayer getSpots={getLifeSpots} onRipple={addRipple} onSplash={handleSplash} onHeart={handleHeart} />

      {/* Pato blanco 3D en vista cenital pixelada libre por toda la pantalla */}
      <HeroDuckLayer
        ref={duckRef}
        getPondRect={getPondRect}
        onRipple={addRipple}
        onFootprint={handleFootprint}
        onBushRustle={handleBushRustle}
        onEatPeck={handleEatPeck}
        onCrumbEaten={handleCrumbEaten}
        onSplash={handleSplash}
        onHeart={handleHeart}
        onDream={handleDream}
      />
    </div>
  )
})

export default HeroPond
