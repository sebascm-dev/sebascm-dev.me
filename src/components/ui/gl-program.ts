// Arranque de WebGL sin parar la página. Compilar un sombreador puede llevar cientos de milisegundos y
// preguntar si ha terminado antes de tiempo la deja esperando: donde se puede, se espera a que avise.

const POLL_MS = 12

const wait = () => new Promise((resolve) => setTimeout(resolve, POLL_MS))

/** Si el navegador no dice cuándo ha pintado, no se espera más de esto */
const PAINT_TIMEOUT_MS = 400

/**
 * Abrir el primer contexto también espera a la tarjeta gráfica, y eso no hay forma de evitarlo: por lo
 * menos, que sea con la página ya a la vista. Se cumple cuando se ha visto el primer pintado.
 */
export function afterPaint(): Promise<void> {
  const isPainted = () => performance.getEntriesByName('first-contentful-paint').length > 0
  if (isPainted() || typeof PerformanceObserver === 'undefined') return Promise.resolve()
  return new Promise((resolve) => {
    const finish = () => {
      observer.disconnect()
      window.clearTimeout(timer)
      resolve()
    }
    const observer = new PerformanceObserver(() => isPainted() && finish())
    const timer = window.setTimeout(finish, PAINT_TIMEOUT_MS)
    observer.observe({ type: 'paint', buffered: true })
  })
}

/** Programa enlazado y listo para usarse; null si el navegador no puede con él */
export async function linkProgram(gl: WebGLRenderingContext, vertex: string, fragment: string): Promise<WebGLProgram | null> {
  const program = gl.createProgram()
  if (!program) return null
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    // Solo se marca: desaparece con el programa
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await wait()
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
  gl.deleteProgram(program)
  return null
}

/**
 * Libera el framebuffer de GPU al desmontar y suelta el slot WebGL cuando el lienzo
 * realmente abandona el DOM (tras un microtask), sin romper el doble montaje de StrictMode.
 */
export function releaseWebGLContext(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined,
  canvas: HTMLCanvasElement | null | undefined
) {
  if (canvas) {
    canvas.width = 1
    canvas.height = 1
  }
  if (!gl) return
  queueMicrotask(() => {
    if (canvas?.isConnected || gl.isContextLost()) return
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  })
}
