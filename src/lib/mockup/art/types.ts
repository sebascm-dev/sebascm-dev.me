import type { DeviceVariant } from '../catalog'
import type { Box, Pen } from './pen'

/** Corners above and below. */
export type Corners = [above: number, below: number]

/** A device as its family describes it, drawn 1000 units wide. */
export type Body = {
  height: number
  screen: Box
  /** Corners of the screen, and its exact outline. */
  radius: Corners
  hole: string
  /** Corner of the body, for its shadow. Bodies that are not a slab cast none. */
  corner?: number
  /** Room the drawing takes around the device, for keys and crowns. */
  margin: number
  draw: (pen: Pen, finish: DeviceVariant) => void
  /** The camera, when it covers part of the screen. */
  front?: (pen: Pen) => void
}

/** What a frame needs to show a device, in thousandths of its width. */
export type Art = {
  height: number
  /** Where the screenshot goes: a little under the body. */
  picture: Box
  radius: Corners
  corner?: number
  margin: number
  /** The drawing that goes over the screenshot, or nothing at all. */
  draw: (finish: DeviceVariant) => string
}
