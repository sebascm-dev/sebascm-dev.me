// Runs the painted backgrounds on one shared WebGL canvas and hands them out
// as CSS images, so every layer that shows a background can use them alike.

import { PAINT_LIMITS, hexToOklab, type BackgroundPreset, type PaintProgram, type Painting } from '@/lib/mockup'
import { VERTEX, fragmentSource } from './shaders'

/** Longest side a painting is drawn at; every browser allows at least this. */
const MAX_SIDE = 8192
/** Paintings kept ready, small ones being far more numerous. */
const CACHE_SIZE = 140

type Runner = { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; programs: Map<PaintProgram, WebGLProgram> }

let runner: Runner | null | undefined

function getRunner(): Runner | null {
  if (runner !== undefined && !runner?.gl.isContextLost()) return runner
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    runner = gl ? { canvas, gl, programs: new Map() } : null
  } catch {
    runner = null
  }
  return runner
}

/** Whether this browser can paint; without it, paintings fall back to CSS. */
export const canPaint = () => typeof document !== 'undefined' && getRunner() !== null

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed to compile')
  return shader
}

function programFor({ gl, programs }: Runner, id: PaintProgram): WebGLProgram {
  const ready = programs.get(id)
  if (ready) return ready
  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource(id)))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program failed to link')
  programs.set(id, program)
  return program
}

function draw(painting: Painting, size: { width: number; height: number }, outputWidth: number): HTMLCanvasElement | null {
  const active = getRunner()
  if (!active) return null
  const { canvas, gl } = active
  const scale = Math.min(outputWidth / size.width, MAX_SIDE / Math.max(size.width, size.height))
  const width = Math.max(1, Math.round(size.width * scale))
  const height = Math.max(1, Math.round(size.height * scale))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const program = programFor(active, painting.program)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  gl.viewport(0, 0, width, height)
  gl.useProgram(program)
  gl.uniform2f(uniform('uSize'), size.width, size.height)
  gl.uniform1f(uniform('uPixel'), size.width / width)
  const colors = painting.colors.slice(0, PAINT_LIMITS.colors)
  gl.uniform3fv(uniform('uColors[0]'), colors.flatMap(hexToOklab))
  gl.uniform1i(uniform('uCount'), colors.length)
  gl.uniform1fv(uniform('uParams[0]'), painting.params.slice(0, PAINT_LIMITS.params))
  gl.uniform1f(uniform('uSeed'), painting.seed ?? 0)
  gl.uniform1f(uniform('uGrain'), painting.grain ?? 0)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  return gl.isContextLost() ? null : canvas
}

const cache = new Map<string, string>()

/**
 * @param size Canvas the picture belongs to; it decides its proportions.
 * @param outputWidth Pixels it is drawn with.
 * @returns A CSS image, or null when the browser cannot paint it.
 */
export function paintImage(painting: Painting, size: { width: number; height: number }, outputWidth: number): string | null {
  const key = JSON.stringify([painting, size.width, size.height, Math.round(outputWidth)])
  const ready = cache.get(key)
  if (ready) {
    // Used again: back to the end of the queue.
    cache.delete(key)
    cache.set(key, ready)
    return ready
  }
  try {
    const canvas = draw(painting, size, outputWidth)
    if (!canvas) return null
    const css = `url("${canvas.toDataURL('image/jpeg', outputWidth > 600 ? 0.94 : 0.86)}")`
    cache.set(key, css)
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
    return css
  } catch (error) {
    console.error('Painting failed', painting.program, error)
    return null
  }
}

/** The same picture as a background that fills its box. */
export function paint(...args: Parameters<typeof paintImage>): string | null {
  const image = paintImage(...args)
  return image && `${image} center / 100% 100% no-repeat`
}

/** Tiles show the whole composition whatever the shape of the canvas. */
const TILE = { width: 1200, height: 800 }

/** What a swatch of the panel shows for a background. */
export function swatch(preset: BackgroundPreset): string {
  return preset.thumb ?? (preset.painting && paint(preset.painting, TILE, 168)) ?? preset.css
}
