// Pinta en un lienzo WebGL las briznas de una capa de hierba: la del suelo o la que crece encima (prado y
// pozas). Cada parcela aporta su dibujo fijo, que da color a la hierba que nace en él.

import { bladesBetween, BLADE_VERTICES, type Blades } from './grass'
import { GRASS_FRAGMENT_SHADER, GRASS_VERTEX_SHADER } from './grass-shader'
import type { GroundArea } from './ground'
import { RIVER_PIXEL } from './river-geometry'
import { frontAt, MAX_GUSTS, type Gust } from './wind'

export interface GrassPlot {
  /** Caja en píxeles de arte relativos al Hero */
  area: GroundArea
  /** Dibujo fijo sobre el que nace la hierba */
  source: HTMLCanvasElement | ImageData
  blades: Blades
  /** Cómo se aclara la punta: color del suelo × `lift` + `tip` */
  lift: number
  tip: [number, number, number]
}

export interface GrassScene {
  /** Segundos, en el mismo reloj que las ráfagas */
  time: number
  gusts: Gust[]
  /** Filas que hay que pintar, en píxeles de arte */
  from: number
  to: number
  /** Brillo, saturación y giro de tono (radianes) */
  light: [number, number, number]
  /** Cuánto ha crecido la hierba de cada parcela (0..1) */
  grown: (plot: GrassPlot) => number
}

async function link(gl: WebGLRenderingContext) {
  const program = gl.createProgram()
  if (!program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, GRASS_VERTEX_SHADER], [gl.FRAGMENT_SHADER, GRASS_FRAGMENT_SHADER]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  // Preguntar antes de tiempo si ha compilado pararía la página: donde se puede, se espera a que avise
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null
}

const ATTRIBUTES = [
  { name: 'aRoot', data: 'roots', size: 2, type: 'SHORT', normalized: false },
  { name: 'aRest', data: 'rests', size: 2, type: 'BYTE', normalized: false },
  { name: 'aTraits', data: 'traits', size: 4, type: 'UNSIGNED_BYTE', normalized: true },
] as const
const UNIFORMS = ['uCanvas', 'uOrigin', 'uSize', 'uTime', 'uGrow', 'uGusts', 'uTip', 'uLift', 'uLight', 'uPaint'] as const

/** null si el navegador no puede con WebGL */
export async function createGrassField(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' })
  const program = gl && (await link(gl))
  if (!gl || !program) return null
  gl.useProgram(program)
  const locations = ATTRIBUTES.map(({ name }) => gl.getAttribLocation(program, name))
  locations.forEach((location) => gl.enableVertexAttribArray(location))
  const uniforms = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation | null
  >
  gl.uniform1i(uniforms.uPaint, 0)
  const planted = new Map<GrassPlot, { texture: WebGLTexture | null; buffers: (WebGLBuffer | null)[] }>()

  const remove = (plot: GrassPlot) => {
    const entry = planted.get(plot)
    if (!entry) return
    gl.deleteTexture(entry.texture)
    entry.buffers.forEach((buffer) => gl.deleteBuffer(buffer))
    planted.delete(plot)
  }

  return {
    add(plot: GrassPlot) {
      const texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texture)
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plot.source)
      const buffers = ATTRIBUTES.map(({ data }) => {
        const buffer = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, plot.blades[data], gl.STATIC_DRAW)
        return buffer
      })
      planted.set(plot, { texture, buffers })
    },
    remove,
    /** Ha cambiado un trozo del dibujo de debajo. `x` e `y`, dentro de la parcela */
    repaint(plot: GrassPlot, x: number, y: number, pixels: ImageData) {
      const entry = planted.get(plot)
      if (!entry) return
      gl.bindTexture(gl.TEXTURE_2D, entry.texture)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    },
    draw({ time, gusts, from, to, light, grown }: GrassScene) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(uniforms.uCanvas, canvas.width, canvas.height)
      gl.uniform1f(uniforms.uTime, time)
      gl.uniform3fv(uniforms.uLight, light)
      const wind = new Float32Array(MAX_GUSTS * 8)
      gusts.slice(0, MAX_GUSTS).forEach((gust, i) => {
        const scaled = [frontAt(gust, time), gust.from, gust.to, gust.speed, gust.lane, gust.half].map((value) => value / RIVER_PIXEL)
        wind.set([...scaled, gust.strength, gust.seed], i * 8)
      })
      gl.uniform4fv(uniforms.uGusts, wind)

      for (const [plot, { texture, buffers }] of planted) {
        const { area, blades } = plot
        const { first, count } = bladesBetween(blades, from - area.y, to - area.y)
        const height = grown(plot)
        if (count === 0 || height <= 0) continue
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.uniform2f(uniforms.uOrigin, area.x, area.y)
        gl.uniform2f(uniforms.uSize, area.width, area.height)
        gl.uniform1f(uniforms.uGrow, height)
        gl.uniform3f(uniforms.uTip, plot.tip[0] / 255, plot.tip[1] / 255, plot.tip[2] / 255)
        gl.uniform1f(uniforms.uLift, plot.lift)
        ATTRIBUTES.forEach(({ size, type, normalized }, i) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i])
          gl.vertexAttribPointer(locations[i], size, gl[type], normalized, 0, 0)
        })
        gl.drawArrays(gl.LINES, first * BLADE_VERTICES, count * BLADE_VERTICES)
      }
    },
    dispose() {
      for (const plot of [...planted.keys()]) remove(plot)
      gl.deleteProgram(program)
    },
  }
}

export type GrassField = NonNullable<Awaited<ReturnType<typeof createGrassField>>>
