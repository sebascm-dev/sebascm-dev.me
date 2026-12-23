import type { GroundArea } from './ground'
import { grassMask, swayGrass } from './wind'
import { registerGrass } from './wind-store'

/**
 * Deja que el viento mueva la hierba de un lienzo ya pintado (prado y pozas). `left` y `top`, su esquina
 * en píxeles de arte relativos al Hero. Hay que llamar a `changed` si se vuelve a pintar `image`.
 */
export function blowOver(ctx: CanvasRenderingContext2D, image: ImageData, left: number, top: number) {
  const layer: GroundArea = { x: left, y: top, width: image.width, height: image.height }
  let mask: Uint8Array | null = null
  const remove = registerGrass({
    area: layer,
    paint(area, breeze) {
      const x = area.x - left
      const y = area.y - top
      if (!breeze) return ctx.putImageData(image, 0, 0, x, y, area.width, area.height)
      mask ??= grassMask(image.data)
      ctx.putImageData(new ImageData(swayGrass(image.data, mask, layer, area, breeze), area.width, area.height), x, y)
    },
  })
  return {
    remove,
    changed: () => {
      mask = null
    },
  }
}
