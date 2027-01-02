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
function heroSpot(href: string): { rect: Rect; image: HTMLImageElement | null } | null {
  for (const link of document.querySelectorAll(`#hero a[data-plot-link="${CSS.escape(href)}"]`)) {
    const image = link.querySelector('img')
    const rect = visibleRect(image?.parentElement ?? link)
    if (rect) return { rect, image }
  }
  return null
}

/** Copia la miniatura ya decodificada sin volver a pedir su URL al servidor. */
export function holdCover(frame: HTMLImageElement) {
  const image = heroSpot(location.pathname)?.image
  if (!image?.naturalWidth || !image.naturalHeight || frame.complete) return
  const still = document.createElement('canvas')
  still.width = image.naturalWidth
  still.height = image.naturalHeight
  const context = still.getContext('2d')
  if (!context) return
  context.drawImage(image, 0, 0)
  still.setAttribute('aria-hidden', 'true')
  still.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;background:#111918'
  frame.after(still)
  const clear = () => still.remove()
  const release = () => {
    if (!still.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return clear()
    const fade = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 })
    fade.finished.then(clear, clear)
  }
  frame.addEventListener('load', release, { once: true })
  frame.addEventListener('error', clear, { once: true })
  return () => {
    frame.removeEventListener('load', release)
    frame.removeEventListener('error', clear)
    clear()
  }
}

/** Medir la imagen en su posición de reposo sobre la roca, antes de elevarse. */
function coverRect(): Rect | null {
  const mark = document.querySelector('[data-plot-overlay] [data-project-surface]')
  return mark && visibleRect(mark)
}

const wait = (ms: number) => new Promise<false>((resolve) => window.setTimeout(() => resolve(false), ms))

let landed: (() => void) | null = null
let current: ViewTransition | null = null
let retreating = false

/** La ficha avisa de que ya está puesta, o ya se ha quitado */
export function land() {
  landed?.()
  landed = null
}

export function canDive(href: string): boolean {
  return (
    typeof document.startViewTransition === 'function' &&
    // En WebKit la captura del Hero con sus lienzos puede cerrar la pestaña.
    !navigator.vendor.startsWith('Apple') &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    document.visibilityState === 'visible' &&
    heroSpot(href) !== null
  )
}

/** La navegación ya terminó. El Hero sigue visible hasta tener la ficha montada
 * y así no se congela la página durante la petición de la ruta. */
export function enterProject(overlay: HTMLElement) {
  const href = location.pathname
  const origin = heroSpot(href)
  if (!origin || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (document.documentElement.dataset.dive) return
  if (!canDive(href)) return approachWithoutSnapshot(overlay)

  overlay.style.visibility = 'hidden'
  let disposed = false
  queueMicrotask(() => {
    if (disposed) return
    dive('in', href, () => {
      overlay.style.removeProperty('visibility')
      overlay.focus({ preventScroll: true })
      land()
    })
  })
  return () => {
    disposed = true
    overlay.style.removeProperty('visibility')
  }
}

/** En WebKit las dos capas siguen la misma trayectoria sin capturar el lienzo. */
function approachWithoutSnapshot(overlay: HTMLElement) {
  const root = document.documentElement
  if (root.dataset.dive || !overlay.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const origin = heroSpot(location.pathname)
  const hero = document.getElementById('hero')
  const stage = overlay.querySelector<HTMLElement>('[data-project-stage]')
  const target = coverRect()
  if (!origin || !target || !stage || !hero) return
  const bounds = hero.getBoundingClientRect()
  const { rect } = origin
  const x = rect.left + rect.width / 2 - target.left - target.width / 2
  const y = rect.top + rect.height / 2 - target.top - target.height / 2
  root.dataset.dive = 'in'
  const timing = { duration: 580, easing: 'cubic-bezier(.45,0,.18,1)' }
  const lift = window.setTimeout(() => { root.dataset.lift = '' }, 415)
  const fade = overlay.animate([
    { opacity: 0, offset: 0 },
    { opacity: 0, offset: .09 },
    { opacity: 1, offset: .66 },
    { opacity: 1 },
  ], { duration: timing.duration })
  const pivot = `${rect.left + rect.width / 2 - bounds.left}px ${rect.top + rect.height / 2 - bounds.top}px`
  const zoom = hero.animate([
    { transformOrigin: pivot, transform: 'none' },
    { transformOrigin: pivot, transform: `translate(${-x}px,${-y}px) scale(${target.width / rect.width})` },
  ], timing)
  const approach = stage.animate([
    { transform: `translate(${x}px,${y}px) scale(${rect.width / target.width})` },
    { transform: 'none' },
  ], timing)
  const finish = () => {
    window.clearTimeout(lift)
    delete root.dataset.lift
    if (root.dataset.dive === 'in') delete root.dataset.dive
  }
  approach.onfinish = finish
  approach.oncancel = finish
  return () => {
    approach.onfinish = null
    approach.oncancel = null
    approach.cancel()
    zoom.cancel()
    fade.cancel()
    finish()
  }
}

/** Vuelta simétrica a `approachWithoutSnapshot` para WebKit, sin capturar lienzos. */
function retreatWithoutSnapshot(href: string, go: () => void) {
  const root = document.documentElement
  if (root.dataset.dive === 'out') return
  const overlay = document.querySelector<HTMLElement>('[data-plot-overlay]')
  const hero = document.getElementById('hero')
  if (root.dataset.dive || !overlay?.animate || !hero || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    go()
    return
  }
  const origin = heroSpot(href)
  const stage = overlay.querySelector<HTMLElement>('[data-project-stage]')
  const target = coverRect()
  pauseScene('camera')
  root.dataset.dive = 'out'
  const animations: Animation[] = []

  if (origin && target && stage) {
    const bounds = hero.getBoundingClientRect()
    const { rect } = origin
    const x = rect.left + rect.width / 2 - target.left - target.width / 2
    const y = rect.top + rect.height / 2 - target.top - target.height / 2
    const pivot = `${rect.left + rect.width / 2 - bounds.left}px ${rect.top + rect.height / 2 - bounds.top}px`
    const timing = { duration: 460, easing: 'cubic-bezier(.7,0,.35,1)', fill: 'forwards' as const }
    animations.push(
      overlay.animate([
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: .34 },
        { opacity: 0, offset: .91 },
        { opacity: 0 },
      ], { duration: timing.duration, fill: 'forwards' }),
      hero.animate([
        { transformOrigin: pivot, transform: `translate(${-x}px,${-y}px) scale(${target.width / rect.width})` },
        { transformOrigin: pivot, transform: 'none' },
      ], timing),
      stage.animate([
        { transform: 'none' },
        { transform: `translate(${x}px,${y}px) scale(${rect.width / target.width})` },
      ], timing),
    )
  } else {
    animations.push(
      overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }),
    )
  }

  let finished = false
  const settle = () => {
    if (finished) return
    finished = true
    const arrival = new Promise<true>((resolve) => {
      landed = () => resolve(true)
    })
    go()
    void Promise.race([arrival, wait(500)]).then(() => {
      animations.forEach((animation) => animation.cancel())
      if (root.dataset.dive === 'out') delete root.dataset.dive
      retreating = false
      resumeScene('camera')
    })
  }
  animations[animations.length - 1].onfinish = settle
  animations[animations.length - 1].oncancel = settle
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
  const touch = window.matchMedia('(pointer: coarse)').matches
  const start = direction === 'in' ? heroSpot(href)?.rect : coverRect()
  pauseScene('camera')
  root.dataset.dive = direction

  const transition = document.startViewTransition(async () => {
    const arrival = new Promise<true>((resolve) => {
      landed = () => resolve(true)
    })
    go()
    if (!(await Promise.race([arrival, wait(touch ? 750 : MAX_WAIT_MS)]))) return transition.skipTransition()

    const spot = heroSpot(href)
    const [far, near] = direction === 'in' ? [start, coverRect()] : [spot?.rect, start]
    if (!far || !near) return transition.skipTransition()
    root.style.setProperty('--dive-hero', cameraMove(far, near))
    root.style.setProperty('--dive-plot', cameraMove(near, far))
    root.style.setProperty('--dive-x', `${near.left + near.width / 2}px`)
    root.style.setProperty('--dive-y', `${near.top + near.height / 2}px`)
  })
  current = transition

  // Cuando las dos imágenes ya coinciden y el paisaje anterior se ha
  // desvanecido, la portada toma el relevo de la cámara al desacelerar.
  let lift: number | undefined
  transition.ready.then(() => {
    if (direction === 'in' && current === transition) {
      lift = window.setTimeout(() => {
        if (current === transition) root.dataset.lift = ''
      }, touch ? 330 : 530)
    }
  }, () => {})

  const finish = () => {
    window.clearTimeout(lift)
    // Otra cámara ha empezado antes de que acabara esta: es ella la que recoge
    if (current !== transition) return
    current = null
    retreating = false
    delete root.dataset.lift
    delete root.dataset.dive
    for (const name of ['--dive-hero', '--dive-plot', '--dive-x', '--dive-y']) root.style.removeProperty(name)
    resumeScene('camera')
  }
  transition.updateCallbackDone.catch(() => {})
  transition.finished.then(finish, finish)
}

export function returnToHero() {
  // Evita disparar dos veces history.back() al pulsar Escape o «Volver» repetidamente durante la salida.
  if (retreating || document.documentElement.dataset.dive === 'out') return
  retreating = true
  const href = window.location.pathname
  if (canDive(href)) {
    dive('out', href, () => window.history.back())
  } else {
    retreatWithoutSnapshot(href, () => {
      window.history.back()
      // En fallback inmediato sin animación liberamos el cerrojo tras encolar la navegación.
      window.setTimeout(() => {
        if (!document.documentElement.dataset.dive) retreating = false
      }, 300)
    })
  }
}
