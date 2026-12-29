// Terreno y senda en lienzos independientes a la escala del pixel art.

import type { GroveTheme, Prop } from '@/lib/project-plot'
import { entranceX, PERIOD, trailX } from './flight-path'
import { CANOPIES, FLORA, FOREST } from './flight-woods'

/** Tres repeticiones a lo alto y siete hierbas a lo ancho; el centro es el (0, 0) del valle */
export const EARTH = { width: 2240, height: PERIOD * 3 }
const TRAIL_WIDTH = 240

async function load(src: string, signal: AbortSignal) {
  const image = new Image()
  const cancel = () => image.removeAttribute('src')
  signal.throwIfAborted()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    image.src = src
    await image.decode()
    return image
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

export async function drawEarth(canvas: HTMLCanvasElement, trail: HTMLCanvasElement, theme: GroveTheme, signal: AbortSignal) {
  const props = [...FLORA, ...FOREST]
  const files = ['/images/plots/turf.webp', `/images/plots/bend-${theme}.webp`, ...new Set(props.map(({ src }) => src))]
  try {
    const images = new Map(await Promise.all(files.map(async (src) => [src, await load(src, signal)] as const)))
    if (signal.aborted) return
    const width = matchMedia('(max-width: 700px)').matches ? 960 : EARTH.width
    canvas.width = width
    canvas.height = EARTH.height
    canvas.style.width = width + 'px'
    const pen = canvas.getContext('2d')
    if (!pen) return
    pen.imageSmoothingEnabled = false
    pen.fillStyle = pen.createPattern(images.get(files[0])!, 'repeat')!
    pen.fillRect(0, 0, width, EARTH.height)
    pen.translate(width / 2, EARTH.height / 2)

    /** Lo que asoma por un extremo entra por el otro */
    const everywhere = (draw: (shift: number) => void) => [-2, -1, 0, 1, 2].forEach((copy) => draw(copy * PERIOD))
    const shade = (x: number, y: number, size: number, strength: number) => {
      const light = pen.createRadialGradient(x, y, 0, x, y, size)
      light.addColorStop(0, `rgb(4 12 14 / ${strength})`)
      light.addColorStop(1, 'rgb(4 12 14 / 0)')
      pen.fillStyle = light
      pen.fillRect(x - size, y - size, size * 2, size * 2)
    }
    const put = ({ src, x, y, width, height, cell }: Prop, shift: number) => {
      const image = images.get(src)!
      const side = image.naturalWidth / (cell?.count ?? 1)
      pen.drawImage(image, side * (cell?.index ?? 0), 0, side, image.naturalHeight, Math.round(x - width / 2), Math.round(y - height / 2 + shift), width, height)
    }
    // Bajo el bosque cerrado hay menos luz
    for (const side of [-1, 1]) {
      const dark = pen.createLinearGradient(side * 230, 0, side * 640, 0)
      dark.addColorStop(0, 'rgb(4 12 14 / 0)')
      dark.addColorStop(1, 'rgb(4 12 14 / 0.6)')
      pen.fillStyle = dark
      pen.fillRect(side > 0 ? 230 : -EARTH.width / 2, -EARTH.height / 2, EARTH.width / 2 - 230, EARTH.height)
    }

    everywhere((shift) => CANOPIES.forEach(({ x, y, width, z }) => shade(x + z * 0.16, y + shift + z * 0.24, width * 0.52, 0.5)))
    everywhere((shift) => FLORA.forEach((prop) => put(prop, shift)))
    everywhere((shift) => [...FOREST].sort((a, b) => a.y - b.y).forEach((prop) => {
      shade(prop.x + 6, prop.y + shift + 10, prop.width * 0.55, 0.55)
      put(prop, shift)
    }))
    canvas.dataset.ready = ''
    trail.width = TRAIL_WIDTH
    trail.height = EARTH.height
    const path = trail.getContext('2d')
    if (!path) return
    const bend = images.get(files[1])!
    let previous = -1
    const start = 138
    // Tras las dos primeras vueltas la misma textura sirve para todo el valle.
    return (snap: number) => {
      const offset = Math.min(snap, PERIOD * 2)
      if (previous === offset) return
      previous = offset
      path.clearRect(0, 0, trail.width, trail.height)
      const origin = trail.height / 2 - offset
      for (let y = -40; y < start && origin + y < trail.height; y++) {
        const shift = Math.round(entranceX(y) - trailX(y))
        path.globalAlpha = Math.min(1, (y + 40) / 22)
        path.drawImage(bend, 0, (y + PERIOD) % PERIOD, TRAIL_WIDTH, 1, shift, origin + y, TRAIL_WIDTH, 1)
      }
      path.globalAlpha = 1
      path.drawImage(bend, 0, start, TRAIL_WIDTH, PERIOD - start, 0, origin + start, TRAIL_WIDTH, PERIOD - start)
      for (let top = origin + PERIOD; top < trail.height; top += PERIOD) path.drawImage(bend, 0, top)
    }
  } catch {
    // Sin el dibujo queda la hierba: el vuelo sigue teniendo sentido
  }
}
