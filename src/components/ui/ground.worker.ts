/// <reference lib="webworker" />

// Calcula fuera del hilo principal los píxeles del suelo y las briznas de hierba (módulos puros).
// Transfiere los ArrayBuffer sin copia al hilo principal para que solo haga un putImageData().

import { createGround, type Ground, type GroundArea, type GroundSpec } from './ground'
import type { RiverPath } from './river-geometry'

type PlainRiverPath = Pick<RiverPath, 'vertices' | 'lengths' | 'total'>

export type GroundWorkerRequest = {
  id: number
  key: string
  spec: GroundSpec
  path: PlainRiverPath | null
  /** El hilo principal aún no ha pintado el lienzo entero para esta `key` (p. ej. si se canceló el primer trabajo) */
  needsFull: boolean
  /** El hilo principal aún no ha registrado las briznas de hierba para esta `key` */
  needsBlades: boolean
}

export type GroundWorkerResponse = {
  id: number
  key: string
  full: boolean
  cols: number
  rows: number
  area: GroundArea
  pixels: Uint8ClampedArray<ArrayBuffer>
  blades?: {
    count: number
    roots: Int16Array<ArrayBuffer>
    rests: Int8Array<ArrayBuffer>
    traits: Uint8Array<ArrayBuffer>
    rows: Uint32Array<ArrayBuffer>
  }
}

let cached: { key: string; ground: Ground } | null = null

self.onmessage = (event: MessageEvent<GroundWorkerRequest>) => {
  const { id, key, spec, path, needsFull, needsBlades } = event.data
  let area: GroundArea | null = null
  let full = false

  if (cached?.key !== key) {
    const ground = createGround(spec)
    ground.flood(path)
    cached = { key, ground }
    area = { x: 0, y: 0, width: ground.cols, height: ground.rows }
    full = true
  } else {
    const dirty = cached.ground.flood(path)
    if (needsFull) {
      area = { x: 0, y: 0, width: cached.ground.cols, height: cached.ground.rows }
      full = true
    } else {
      area = dirty
    }
  }

  const { ground } = cached
  const transfer: Transferable[] = []
  let pixels: Uint8ClampedArray<ArrayBuffer>
  let outArea: GroundArea

  if (area && area.width > 0 && area.height > 0) {
    pixels = ground.paint(area)
    outArea = area
    transfer.push(pixels.buffer)
  } else {
    pixels = new Uint8ClampedArray(0)
    outArea = { x: 0, y: 0, width: 0, height: 0 }
  }

  let bladesPayload: GroundWorkerResponse['blades']
  if (needsBlades) {
    const blades = ground.sprout()
    const rowsCopy = new Uint32Array(blades.rows)
    bladesPayload = {
      count: blades.count,
      roots: blades.roots,
      rests: blades.rests,
      traits: blades.traits,
      rows: rowsCopy,
    }
    transfer.push(blades.roots.buffer, blades.rests.buffer, blades.traits.buffer, rowsCopy.buffer)
  }

  const msg: GroundWorkerResponse = {
    id,
    key,
    full,
    cols: ground.cols,
    rows: ground.rows,
    area: outArea,
    pixels,
    blades: bladesPayload,
  }
  self.postMessage(msg, transfer)
}
