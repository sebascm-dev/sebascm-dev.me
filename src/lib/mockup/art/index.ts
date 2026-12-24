// Drawings of the devices: which one each device uses, and how the screenshot
// fits in it.

import { BARE_FINISH, type DevicePreset, type DeviceVariant } from '../catalog'
import { svgDataUrl } from '../svg'
import { desktopBody, laptopBody } from './computers'
import { createPen, inset } from './pen'
import { phoneBody } from './phones'
import { tabletBody } from './tablets'
import type { Art, Body } from './types'
import { watchBody } from './watches'

export type { Art } from './types'

/** How far the screenshot goes under the body, so that no gap shows between them. */
const OVERLAP = 1.5

const FAMILIES = [phoneBody, tabletBody, laptopBody, desktopBody, watchBody]

/** The screenshot under its body. */
function dressed({ height, screen, radius: [above, below], hole, corner, margin, draw, front }: Body): Art {
  return {
    height,
    picture: inset(screen, -OVERLAP),
    // Squarer than the hole, whose corners are smoother than the ones of CSS.
    radius: [above * 0.86, below * 0.86],
    corner,
    margin,
    draw(finish) {
      const pen = createPen()
      draw(pen, finish)
      pen.cut(hole)
      front?.(pen)
      return pen.toSvg(inset({ x: 0, y: 0, width: 1000, height }, -margin))
    },
  }
}

/** The screen on its own, as wide as the whole device was. */
function bare({ screen, radius: [above, below], front }: Body): Art {
  const k = 1000 / screen.width
  const height = screen.height * k
  return {
    height,
    picture: { x: 0, y: 0, width: 1000, height },
    radius: [above * k, below * k],
    corner: above * k,
    margin: 0,
    draw() {
      if (!front) return ''
      const pen = createPen()
      front(pen)
      return pen.toSvg(screen)
    },
  }
}

const known = new Map<string, Art | null>()

/** Drawing of a device, or null for the ones that have no body. */
export function deviceArt({ id, screen }: DevicePreset, variantId?: string): Art | null {
  const alone = variantId === BARE_FINISH
  const key = alone ? `${id}/${BARE_FINISH}` : id
  const old = known.get(key)
  if (old !== undefined) return old
  let body: Body | null = null
  if (screen) for (const family of FAMILIES) body ??= family(id, screen.width / screen.height)
  const art = body && (alone ? bare(body) : dressed(body))
  known.set(key, art)
  return art
}

const pictures = new Map<string, string>()

/** Address of the drawing of a device in one of its finishes; empty when there is nothing to draw. */
export function deviceArtUrl(device: DevicePreset, variant: DeviceVariant): string {
  const key = `${device.id}/${variant.id}`
  const old = pictures.get(key)
  if (old !== undefined) return old
  const markup = deviceArt(device, variant.id)?.draw(variant)
  const url = markup ? svgDataUrl(markup) : ''
  pictures.set(key, url)
  return url
}
