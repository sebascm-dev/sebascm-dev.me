// Which part of a screenshot shows on a screen that is not of its shape.
// Shapes are always width / height.

export type Framing = {
  /** Size over the one that just fills the screen, in %. */
  zoom: number
  /** Which part shows of what does not fit: 0 is the left or the top, 100 the opposite side. */
  x: number
  y: number
}

/** Fills the screen from its top, like a page that has just been opened. */
export const DEFAULT_FRAMING: Framing = { zoom: 100, x: 50, y: 0 }

export const MAX_FRAMING_ZOOM = 400

/** A place inside something else, in % of it. */
export type Area = { left: number; top: number; width: number; height: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Zoom at which the whole picture is in sight. */
export const wholeZoom = (picture: number, screen: number) => 100 * Math.min(picture / screen, screen / picture)

/** Where the picture goes on the screen. Along the side it does not reach, it stays in the middle. */
export function picturePlace({ zoom, x, y }: Framing, picture: number, screen: number): Area {
  const width = Math.max(1, picture / screen) * zoom
  const height = Math.max(1, screen / picture) * zoom
  const start = (size: number, at: number) => ((100 - size) * (size > 100 ? at : 50)) / 100
  return { left: start(width, x), top: start(height, y), width, height }
}

/** The other way round: the part of the picture that the screen shows. */
export function visibleArea(framing: Framing, picture: number, screen: number): Area {
  const place = picturePlace(framing, picture, screen)
  const cut = (start: number, size: number) => {
    const from = Math.max(0, (-start / size) * 100)
    return [from, Math.min(100, ((100 - start) / size) * 100) - from]
  }
  const [left, width] = cut(place.left, place.width)
  const [top, height] = cut(place.top, place.height)
  return { left, top, width, height }
}

/** Moves the part that shows by some % of the picture, up to its edges. */
export function moveFraming(framing: Framing, right: number, down: number, picture: number, screen: number): Framing {
  const { width, height } = picturePlace(framing, picture, screen)
  const along = (at: number, by: number, size: number) => (size > 100 ? clamp(at + (by * size) / (size - 100), 0, 100) : at)
  return { ...framing, x: along(framing.x, right, width), y: along(framing.y, down, height) }
}

/** Another zoom, no smaller than the whole picture. */
export function zoomFraming(framing: Framing, zoom: number, picture: number, screen: number): Framing {
  return { ...framing, zoom: clamp(zoom, wholeZoom(picture, screen), MAX_FRAMING_ZOOM) }
}
