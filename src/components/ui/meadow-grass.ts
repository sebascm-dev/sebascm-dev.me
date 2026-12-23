import { plantOnGreen } from './grass'
import { noise } from './terrain-brush'
import { registerGrass } from './wind-store'

/** Siembra briznas en lo verde de un claro ya pintado: el prado de los patos o la poza de un proyecto */
export function plantMeadow(image: ImageData, { left, top }: { left: number; top: number }) {
  const area = { x: left, y: top, width: image.width, height: image.height }
  const blades = plantOnGreen(image.data, image.width, image.height, noise)
  return registerGrass({ area, source: image, blades, lift: 1.25, tip: [125, 120, 20] }, 'meadow')
}
