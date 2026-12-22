'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { createMaskNavGrid } from './duck-ai'
import HeroDuckLayer, { type HeroDuckHandle } from './HeroDuckLayer'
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
  /** Inyecta una onda en coordenadas UV normalizadas (0..1); pensada para el cursor y el pato 3D */
  addRipple: (u: number, v: number, strength?: number) => void
}

const NAV_SAMPLE_W = 64
const NAV_SAMPLE_H = 51

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Failed to load ${src}`))
    img.src = src
  })
}

function createTexture(gl: WebGLRenderingContext, unit: number, image: HTMLImageElement): WebGLTexture | null {
  const texture = gl.createTexture()
  if (!texture) return null
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  return texture
}

/** Extrae el canal azul (cuenca profunda navegable) de pond-mask.png para guiar al pato 3D */
function extractDepthNavGrid(maskImage: HTMLImageElement) {
  try {
    const offscreen = document.createElement('canvas')
    offscreen.width = NAV_SAMPLE_W
    offscreen.height = NAV_SAMPLE_H
    const ctx = offscreen.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(maskImage, 0, 0, NAV_SAMPLE_W, NAV_SAMPLE_H)
    const { data } = ctx.getImageData(0, 0, NAV_SAMPLE_W, NAV_SAMPLE_H)
    const depth = new Uint8Array(NAV_SAMPLE_W * NAV_SAMPLE_H)
    for (let i = 0; i < depth.length; i++) {
      depth[i] = data[i * 4 + 2]
    }
    return createMaskNavGrid(depth, NAV_SAMPLE_W, NAV_SAMPLE_H)
  } catch {
    return null
  }
}

/**
 * Estanque pixel-art animado con shader WebGL ligero + pato 3D en vista cenital pixelada:
 * - Solo mueve los píxeles de agua (piedras y arena permanecen 100 % fijas mediante máscara RGB).
 * - El pato 3D navega dentro de la máscara real de agua, deja estelas en el shader, mira al cursor,
 *   acude a los clics en el agua y hace «cuac» si haces clic sobre él.
 * - Se pausa automáticamente si la pestaña está oculta o fuera de pantalla y respeta `prefers-reduced-motion`.
 */
const HeroPond = forwardRef<HeroPondHandle>(function HeroPond(_props, ref) {
  const reducedMotion = useReducedMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const duckRef = useRef<HeroDuckHandle>(null)
  const [webglReady, setWebglReady] = useState(false)
  const [hoveringDuck, setHoveringDuck] = useState(false)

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

  useImperativeHandle(ref, () => ({ addRipple }), [addRipple])

  useEffect(() => {
    if (reducedMotion) return
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    })
    if (!gl) return

    let disposed = false
    let rafId = 0
    let visible = true
    let textures: WebGLTexture[] = []
    let buffer: WebGLBuffer | null = null
    let program: WebGLProgram | null = null

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, POND_VERTEX_SHADER)
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, POND_FRAGMENT_SHADER)
    if (!vertexShader || !fragmentShader) return

    program = gl.createProgram()
    if (!program) return
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      return
    }
    gl.deleteShader(vertexShader)
    gl.deleteShader(fragmentShader)

    gl.useProgram(program)

    buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    )
    const aPosition = gl.getAttribLocation(program, 'aPosition')
    gl.enableVertexAttribArray(aPosition)
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0)

    const uPond = gl.getUniformLocation(program, 'uPond')
    const uMask = gl.getUniformLocation(program, 'uMask')
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uPixelGrid = gl.getUniformLocation(program, 'uPixelGrid')
    const uRipples = gl.getUniformLocation(program, 'uRipples')

    gl.uniform1i(uPond, 0)
    gl.uniform1i(uMask, 1)
    gl.uniform2f(uPixelGrid, POND_PIXEL_GRID[0], POND_PIXEL_GRID[1])

    for (let i = 0; i < POND_MAX_RIPPLES; i++) {
      ripplesRef.current[i * 4 + 2] = -10
      ripplesRef.current[i * 4 + 3] = 0
    }

    const renderFrame = (now: number) => {
      if (disposed) return
      if (!visible || document.hidden) {
        rafId = 0
        return
      }
      const elapsedSec = (now - startTimeRef.current) / 1000
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uTime, elapsedSec)
      gl.uniform4fv(uRipples, ripplesRef.current)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      rafId = window.requestAnimationFrame(renderFrame)
    }

    const startLoop = () => {
      if (!disposed && visible && !document.hidden && rafId === 0) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId)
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
                window.cancelAnimationFrame(rafId)
                rafId = 0
              }
            },
            { threshold: 0.01 }
          )
        : null
    observer?.observe(container)
    document.addEventListener('visibilitychange', onVisibilityChange)

    Promise.all([loadImage(POND_TEXTURE_SRC), loadImage(POND_MASK_SRC)])
      .then(([pondImg, maskImg]) => {
        if (disposed) return
        const nav = extractDepthNavGrid(maskImg)
        if (nav) duckRef.current?.setNavGrid(nav)

        const t0 = createTexture(gl, 0, pondImg)
        const t1 = createTexture(gl, 1, maskImg)
        if (!t0 || !t1) return
        textures = [t0, t1]
        startTimeRef.current = performance.now()
        renderFrame(startTimeRef.current)
        setWebglReady(true)
      })
      .catch(() => {
        // Mantiene la imagen estática de respaldo sin romper la portada
      })

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const tex of textures) gl.deleteTexture(tex)
      if (buffer) gl.deleteBuffer(buffer)
      if (program) gl.deleteProgram(program)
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
      data-cursor={hoveringDuck ? 'pointer' : undefined}
      className={`relative aspect-[5/4] w-full select-none ${hoveringDuck ? 'cursor-pointer' : ''}`}
      onPointerMove={(event) => {
        const uv = uvFromClient(event.clientX, event.clientY)
        if (!uv) return
        duckRef.current?.setPointer(uv.u, uv.v)
        const overDuck = duckRef.current?.isHit(uv.u, uv.v) ?? false
        setHoveringDuck((prev) => (prev === overDuck ? prev : overDuck))

        const now = performance.now()
        if (now - lastMoveRippleRef.current < 180) return
        lastMoveRippleRef.current = now
        addRipple(uv.u, uv.v, 0.72)
      }}
      onPointerLeave={() => {
        duckRef.current?.setPointer(null, null)
        setHoveringDuck(false)
      }}
      onPointerDown={(event) => {
        const uv = uvFromClient(event.clientX, event.clientY)
        if (!uv) return
        const reaction = duckRef.current?.handleClick(uv.u, uv.v)
        if (reaction !== 'quack') {
          addRipple(uv.u, uv.v, 1.15)
        }
      }}
    >
      {/* Halo ambiental muy sutil bajo el agua para integrarlo en el fondo oscuro */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[14%_8%_10%_10%] rounded-full blur-2xl"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(34, 211, 238, 0.12) 0%, transparent 72%)',
        }}
      />

      {/* Respaldo estático inmediato (y fallback si WebGL no está disponible o hay reduced-motion) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={POND_TEXTURE_SRC}
        alt=""
        aria-hidden="true"
        width={POND_WIDTH}
        height={POND_HEIGHT}
        decoding="async"
        className={`relative block h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.72)] transition-opacity duration-300 ${
          webglReady && !reducedMotion ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Canvas WebGL con shader de agua (solo anima donde la máscara marca agua) */}
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          width={POND_WIDTH}
          height={POND_HEIGHT}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.72)] transition-opacity duration-300 ${
            webglReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Pato 3D en vista cenital pixelada sobre el estanque */}
      <HeroDuckLayer ref={duckRef} onRipple={addRipple} />
    </div>
  )
})

export default HeroPond
