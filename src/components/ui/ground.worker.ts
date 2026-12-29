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
  live: boolean
}

export type GroundWorkerResponse = {
  id: number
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

let cached: { key: string; ground: Ground; planted: boolean } | null = null

self.onmessage = (event: MessageEvent<GroundWorkerRequest>) => {
  const { id, key, spec, path, live } = event.data
  let area: GroundArea | null = null

  if (cached?.key !== key) {
    const ground = createGround(spec)
    ground.flood(path)
    cached = { key, ground, planted: false }
    area = { x: 0, y: 0, width: ground.cols, height: ground.rows }
  } else {
    area = cached.ground.flood(path)
  }

  const { ground } = cached
  if (!area) {
    // El río no ensució nada nuevo; solo aseguramos que la hierba quede sembrada si falta
    if (live && !cached.planted) {
      cached.planted = true
      const blades = ground.sprout()
      const rowsCopy = new Uint32Array(blades.rows)
      const msg: GroundWorkerResponse = {
        id,
        cols: ground.cols,
        rows: ground.rows,
        area: { x: 0, y: 0, width: 0, height: 0 },
        pixels: new Uint8ClampedArray(0),
        blades: {
          count: blades.count,
          roots: blades.roots,
          rests: blades.rests,
          traits: blades.traits,
          rows: rowsCopy,
        },
      }
      self.postMessage(msg, [blades.roots.buffer, blades.rests.buffer, blades.traits.buffer, rowsCopy.buffer])
    } else {
      const msg: GroundWorkerResponse = {
        id,
        cols: ground.cols,
        rows: ground.rows,
        area: { x: 0, y: 0, width: 0, height: 0 },
        pixels: new Uint8ClampedArray(0),
      }
      self.postMessage(msg)
    }
    return
  }

  const pixels = ground.paint(area)
  const transfer: Transferable[] = [pixels.buffer]
  let bladesPayload: GroundWorkerResponse['blades']
  if (live && !cached.planted) {
    cached.planted = true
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
    cols: ground.cols,
    rows: ground.rows,
    area,
    pixels,
    blades: bladesPayload,
  }
  self.postMessage(msg, transfer)
}
