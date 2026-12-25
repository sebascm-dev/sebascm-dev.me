// Runs the programs of the painted pictures on WebGL. Backgrounds that stand
// still come out as CSS images, so every layer that shows one can use them
// alike; what moves is drawn, moment by moment, on a canvas of its own.

import { PAINT_LIMITS, hexToOklab, type BackgroundPreset, type Painting } from '@/lib/mockup'
import { VERTEX, fragmentSource, type Program } from './shaders'

/** Longest side a painting is drawn at; every browser allows at least this. */
const MAX_SIDE = 8192
/** Paintings kept ready, small ones being far more numerous. */
const CACHE_SIZE = 140
/** Pictures kept in the memory of the GPU. */
const TEXTURES = 4

/** What a program draws with. A background brings its colours and numbers, and a shadow, the picture that casts it. */
export type Brush = Partial<Omit<Painting, 'program'>> & {
  program: Program
  /** Address of a picture that has been loaded. */
  picture?: string
  /** Twice as wide and as tall, going back at the middle: it repeats without a seam. */
  mirrored?: boolean
}
type Size = { width: number; height: number }

type Runner = {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  /** With what each one receives, or null when it does not work here. */
  programs: Map<Program, { program: WebGLProgram; uniform: (name: string) => WebGLUniformLocation | null } | null>
  textures: Map<string, WebGLTexture>
}

/**
 * What moves goes apart: its canvas keeps the size of the largest picture it
 * draws, where that of the others takes the size of each.
 */
const runners: Record<'still' | 'live', Runner | null | undefined> = { still: undefined, live: undefined }

function getRunner(kind: keyof typeof runners): Runner | null {
  const known = runners[kind]
  if (known !== undefined && !known?.gl.isContextLost()) return known
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2', { antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    return (runners[kind] = gl ? { canvas, gl, programs: new Map(), textures: new Map() } : null)
  } catch {
    return (runners[kind] = null)
  }
}

/** Whether this browser can paint; without it, paintings fall back to CSS. */
export const canPaint = () => typeof document !== 'undefined' && getRunner('still') !== null

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed to compile')
  return shader
}

function programFor({ gl, programs }: Runner, id: Program) {
  const known = programs.get(id)
  if (known !== undefined) return known
  // Until it is known to work: what moves would try it again with every frame.
  programs.set(id, null)
  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource(id)))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program failed to link')
  const places = new Map<string, WebGLUniformLocation | null>()
  const uniform = (name: string) => {
    let place = places.get(name)
    if (place === undefined) places.set(name, (place = gl.getUniformLocation(program, name)))
    return place
  }
  const ready = { program, uniform }
  programs.set(id, ready)
  return ready
}

// ─── Pictures to draw with ──────────────────────────────────────────────────

const pictures = new Map<string, HTMLImageElement>()
export const hasPicture = (address: string) => pictures.has(address)

/** Brings a picture, for the programs that draw with one. */
export async function loadPicture(address: string): Promise<void> {
  if (pictures.has(address)) return
  const image = new Image()
  image.src = address
  await image.decode()
  pictures.set(address, image)
}

function bindPicture({ gl, textures }: Runner, address: string) {
  const known = textures.get(address)
  if (known) return gl.bindTexture(gl.TEXTURE_2D, known)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  // They are greys: one channel holds all there is.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, pictures.get(address)!)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
  textures.set(address, texture)
  const [[oldest, spare]] = textures
  if (textures.size <= TEXTURES) return
  gl.deleteTexture(spare)
  textures.delete(oldest)
}

// ─── Drawing ────────────────────────────────────────────────────────────────

/** Draws in the lower left corner of the canvas of a runner, and says how much of it it has taken. */
function draw(kind: keyof typeof runners, brush: Brush, size: Size, outputWidth: number, time = 0): (Size & { canvas: HTMLCanvasElement }) | null {
  const runner = getRunner(kind)
  if (!runner || (brush.picture && !hasPicture(brush.picture))) return null
  const { canvas, gl } = runner
  const folds = brush.mirrored ? 2 : 1
  const scale = Math.min(outputWidth / size.width, MAX_SIDE / folds / Math.max(size.width, size.height))
  const width = folds * Math.max(1, Math.round(size.width * scale))
  const height = folds * Math.max(1, Math.round(size.height * scale))
  const [wide, tall] = kind === 'live' ? [Math.max(canvas.width, width), Math.max(canvas.height, height)] : [width, height]
  if (canvas.width !== wide || canvas.height !== tall) {
    canvas.width = wide
    canvas.height = tall
  }
  const ready = programFor(runner, brush.program)
  if (!ready) return null
  const { program, uniform } = ready
  gl.viewport(0, 0, width, height)
  gl.useProgram(program)
  gl.uniform2f(uniform('uSize'), size.width, size.height)
  gl.uniform1f(uniform('uPixel'), (folds * size.width) / width)
  gl.uniform1i(uniform('uMirrored'), folds - 1)
  gl.uniform1f(uniform('uTime'), time)
  const { colors, params, seed = 0, grain = 0, picture } = brush
  if (colors) {
    const used = colors.slice(0, PAINT_LIMITS.colors)
    gl.uniform3fv(uniform('uColors[0]'), used.flatMap(hexToOklab))
    gl.uniform1i(uniform('uCount'), used.length)
  }
  if (params) gl.uniform1fv(uniform('uParams[0]'), params.slice(0, PAINT_LIMITS.params))
  gl.uniform1f(uniform('uSeed'), seed)
  gl.uniform1f(uniform('uGrain'), grain)
  if (picture) bindPicture(runner, picture)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  return gl.isContextLost() ? null : { canvas, width, height }
}

/**
 * Draws a moment of a picture all over a canvas, which takes the size it needs.
 *
 * @param size Canvas of the slide; it decides the proportions.
 * @param outputWidth Pixels it is drawn with.
 * @param time Seconds since the slide came.
 */
export function paintOn(target: HTMLCanvasElement, brush: Brush, size: Size, outputWidth: number, time: number) {
  const context = target.getContext('2d')
  if (!context) return
  try {
    const drawn = draw('live', brush, size, outputWidth, time)
    if (!drawn) return
    const { canvas, width, height } = drawn
    if (target.width !== width || target.height !== height) {
      target.width = width
      target.height = height
    }
    context.globalCompositeOperation = 'copy'
    context.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
  } catch (error) {
    console.error('Painting failed', brush.program, error)
  }
}

/** Gives back the memory of the largest pictures, when they have been those of a file. */
export function restPainter() {
  const canvas = runners.live?.canvas
  if (canvas) canvas.width = canvas.height = 1
}

const cache = new Map<string, string>()

/**
 * @param size Canvas the picture belongs to; it decides its proportions.
 * @param outputWidth Pixels it is drawn with.
 * @param mirrored To be repeated: see `Brush`.
 * @returns A CSS image, or null when the browser cannot paint it.
 */
export function paintImage(painting: Painting, size: Size, outputWidth: number, mirrored = false): string | null {
  const key = JSON.stringify([painting, size.width, size.height, Math.round(outputWidth), mirrored])
  const ready = cache.get(key)
  if (ready) {
    // Used again: back to the end of the queue.
    cache.delete(key)
    cache.set(key, ready)
    return ready
  }
  try {
    const drawn = draw('still', { ...painting, mirrored }, size, outputWidth)
    if (!drawn) return null
    const css = `url("${drawn.canvas.toDataURL('image/jpeg', outputWidth > 600 ? 0.94 : 0.86)}")`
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
