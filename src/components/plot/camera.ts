// La cámara que baja del Hero al sitio de un proyecto y vuelve a subir. Es una transición nativa del navegador:
// la foto del Hero y la de la ficha se mueven como un solo plano, haciendo coincidir la captura en las dos, y a
// mitad de camino una se funde en la otra. Todo son `transform`, así que no depende de lo ocupada que esté la página.

import { pauseScene, resumeScene } from '@/components/ui/scene-clock'

export type DiveDirection = 'in' | 'out'

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** Si la ficha tarda más que esto (red muy lenta), se entra sin cámara antes que dejar la página parada */
const MAX_WAIT_MS = 1500
/** Lo que se espera a que las imágenes de la ficha se puedan pintar */
const DECODE_MS = 280

/** Movimiento que lleva la captura de `from` a `to` arrastrando toda la vista con ella */
export function cameraMove(from: Rect, to: Rect): string {
  const scale = to.width / from.width
  const x = to.left + to.width / 2 - (from.left + from.width / 2) * scale
  const y = to.top + to.height / 2 - (from.top + from.height / 2) * scale
  return `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(5)})`
}

const visibleRect = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return width > 0 && height > 0 ? { left, top, width, height } : null
}

/** La captura del proyecto en el Hero. Hay dos enlaces, el del césped y el del río del móvil: vale el que se ve */
function heroSpot(href: string): { rect: Rect; image: string | null } | null {
  for (const link of document.querySelectorAll(`#hero a[data-plot-link="${CSS.escape(href)}"]`)) {
    const image = link.querySelector('img')
    const rect = visibleRect(image?.parentElement ?? link)
    if (rect) return { rect, image: image?.currentSrc || null }
  }
  return null
}

const cover = () => document.querySelector<HTMLElement>('[data-plot-overlay] [data-plot-cover]')

/** El sitio de la portada en la pantalla cuando se llega. Al irse vale también con la cámara lejos de ella: lo que se
 *  esté viendo se encoge hacia su sitio del Hero */
function coverRect(): Rect | null {
  const mark = document.querySelector('[data-plot-overlay] [data-flight-mark]')
  return mark && visibleRect(mark)
}

const wait = (ms: number) => new Promise<false>((resolve) => window.setTimeout(() => resolve(false), ms))

let landed: (() => void) | null = null
let current: ViewTransition | null = null

/** La ficha avisa de que ya está puesta, o ya se ha quitado */
export function land() {
  landed?.()
  landed = null
}

export function canDive(href: string): boolean {
  return (
    typeof document.startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    document.visibilityState === 'visible' &&
    heroSpot(href) !== null
  )
}

let warm = false

/** La primera vez que se usa la cámara, la tarjeta gráfica tiene que preparar sus efectos y da un tirón. Al acercar
 *  el ratón a un proyecto se hace una toma sin moverse, que no se nota, y al pulsar ya está todo listo */
export function warmUp(href: string) {
  if (warm || current || !canDive(href)) return
  warm = true
  const root = document.documentElement
  root.dataset.dive = 'warm'
  const transition = document.startViewTransition(() => {})
  const finish = () => {
    if (root.dataset.dive === 'warm') delete root.dataset.dive
  }
  transition.ready.catch(() => {})
  transition.finished.then(finish, finish)
}

/** Mueve la cámara mientras `go` cambia de página */
export function dive(direction: DiveDirection, href: string, go: () => void) {
  const root = document.documentElement
  const start = direction === 'in' ? heroSpot(href)?.rect : coverRect()
  pauseScene('camera')
  root.dataset.dive = direction

  const transition = document.startViewTransition(async () => {
    const arrival = new Promise<true>((resolve) => {
      landed = () => resolve(true)
    })
    go()
    if (!(await Promise.race([arrival, wait(MAX_WAIT_MS)]))) return transition.skipTransition()

    const spot = heroSpot(href)
    const [far, near] = direction === 'in' ? [start, coverRect()] : [spot?.rect, start]
    if (!far || !near) return transition.skipTransition()
    root.style.setProperty('--dive-hero', cameraMove(far, near))
    root.style.setProperty('--dive-plot', cameraMove(near, far))
    root.style.setProperty('--dive-x', `${near.left + near.width / 2}px`)
    root.style.setProperty('--dive-y', `${near.top + near.height / 2}px`)
    if (direction === 'out') return

    // La captura del Hero ya está bajada: hace de fondo hasta que llegue la grande
    const frame = cover()
    if (frame && spot?.image) frame.style.backgroundImage = `url("${spot.image}")`
    const images = [...document.querySelectorAll<HTMLImageElement>('[data-plot-overlay] [data-plot-first] img')]
    await Promise.race([Promise.all(images.map((image) => image.decode().catch(() => {}))), wait(DECODE_MS)])
  })
  current = transition

  const finish = () => {
    // Otra cámara ha empezado antes de que acabara esta: es ella la que recoge
    if (current !== transition) return
    current = null
    delete root.dataset.dive
    for (const name of ['--dive-hero', '--dive-plot', '--dive-x', '--dive-y']) root.style.removeProperty(name)
    resumeScene('camera')
  }
  transition.ready.catch(() => {})
  transition.updateCallbackDone.catch(() => {})
  transition.finished.then(finish, finish)
}
