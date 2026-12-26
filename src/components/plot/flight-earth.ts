// El suelo del valle: hierba, senda, bosque lejano y lo que crece a ras de tierra, en un solo lienzo de un píxel por
// píxel de arte. La tarjeta gráfica lo amplía sin difuminarlo y ocupa muy poca memoria.

import type { GroveTheme, Prop } from '@/lib/project-plot'
import { PERIOD } from './flight-path'
import { CANOPIES, FLORA, FOREST } from './flight-woods'

/** Tres repeticiones a lo alto y siete hierbas a lo ancho; el centro es el (0, 0) del valle */
export const EARTH = { width: 2240, height: PERIOD * 3 }
const TRAIL_WIDTH = 240

function load(src: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = src
  return image.decode().then(() => image)
}

export async function drawEarth(canvas: HTMLCanvasElement, theme: GroveTheme, signal: AbortSignal) {
  const props = [...FLORA, ...FOREST]
  const files = ['/images/plots/turf.webp', `/images/plots/bend-${theme}.webp`, ...new Set(props.map(({ src }) => src))]
  try {
    const images = new Map(await Promise.all(files.map(async (src) => [src, await load(src)] as const)))
    if (signal.aborted) return
    Object.assign(canvas, EARTH)
    const pen = canvas.getContext('2d')
    if (!pen) return
    pen.imageSmoothingEnabled = false
    pen.fillStyle = pen.createPattern(images.get(files[0])!, 'repeat')!
    pen.fillRect(0, 0, EARTH.width, EARTH.height)
    pen.translate(EARTH.width / 2, EARTH.height / 2)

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
    everywhere((shift) => pen.drawImage(images.get(files[1])!, -TRAIL_WIDTH / 2, shift))
    everywhere((shift) => CANOPIES.forEach(({ x, y, width, z }) => shade(x + z * 0.16, y + shift + z * 0.24, width * 0.52, 0.5)))
    everywhere((shift) => FLORA.forEach((prop) => put(prop, shift)))
    everywhere((shift) => [...FOREST].sort((a, b) => a.y - b.y).forEach((prop) => {
      shade(prop.x + 6, prop.y + shift + 10, prop.width * 0.55, 0.55)
      put(prop, shift)
    }))
    canvas.dataset.ready = ''
  } catch {
    // Sin el dibujo se ve la hierba de la página: el vuelo sigue teniendo sentido
  }
}
