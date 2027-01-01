// Caché compartida de las dos texturas del estanque y su mapa de profundidad (64×51):
// evita que PondPreview, HeroPond y HeroAmbience descarguen y decodifiquen los mismos
// archivos varias veces en la misma carga.

import { POND_MASK_SRC, POND_TEXTURE_SRC } from './pond-shader'

export const POND_MASK_SAMPLE_W = 64
export const POND_MASK_SAMPLE_H = 51

const imageCache = new Map<string, Promise<HTMLImageElement>>()
let depthCache: Uint8Array | null = null
let depthPromise: Promise<Uint8Array | null> | null = null

export function loadPondAsset(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src)
  if (existing) return existing
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => {
      imageCache.delete(src)
      reject(new Error(`Failed to load ${src}`))
    }
    img.src = src
  })
  imageCache.set(src, promise)
  return promise
}

export function warmPondAssets() {
  if (typeof window === 'undefined') return
  void loadPondAsset(POND_TEXTURE_SRC).catch(() => {})
  void loadPondAsset(POND_MASK_SRC).catch(() => {})
}

export function extractPondDepth(maskImage: HTMLImageElement): Uint8Array | null {
  if (depthCache) return depthCache
  try {
    const offscreen = document.createElement('canvas')
    offscreen.width = POND_MASK_SAMPLE_W
    offscreen.height = POND_MASK_SAMPLE_H
    const ctx = offscreen.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(maskImage, 0, 0, POND_MASK_SAMPLE_W, POND_MASK_SAMPLE_H)
    const { data } = ctx.getImageData(0, 0, POND_MASK_SAMPLE_W, POND_MASK_SAMPLE_H)
    const depth = new Uint8Array(POND_MASK_SAMPLE_W * POND_MASK_SAMPLE_H)
    for (let i = 0; i < depth.length; i++) depth[i] = data[i * 4 + 2]
    depthCache = depth
    return depth
  } catch {
    return null
  }
}

export function getPondDepthSync(): Uint8Array | null {
  return depthCache
}

/** ¿Hay agua del estanque en este punto? `pond` es su caja, en las mismas coordenadas. Sin la máscara cargada, no */
export function isPondWaterAt(
  pond: { left: number; top: number; width: number; height: number },
  x: number,
  y: number
): boolean {
  const col = Math.floor(((x - pond.left) / pond.width) * POND_MASK_SAMPLE_W)
  const row = Math.floor(((y - pond.top) / pond.height) * POND_MASK_SAMPLE_H)
  if (!depthCache || col < 0 || row < 0 || col >= POND_MASK_SAMPLE_W || row >= POND_MASK_SAMPLE_H) return false
  return depthCache[row * POND_MASK_SAMPLE_W + col] > 60
}

export function ensurePondDepth(): Promise<Uint8Array | null> {
  if (depthCache) return Promise.resolve(depthCache)
  if (depthPromise) return depthPromise
  depthPromise = loadPondAsset(POND_MASK_SRC)
    .then((img) => extractPondDepth(img))
    .catch(() => {
      depthPromise = null
      return null
    })
  return depthPromise
}
