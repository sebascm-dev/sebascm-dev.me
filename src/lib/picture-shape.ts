import sharp from 'sharp'
import type { StopShape } from './project-stops'

/** Con el principio del archivo basta para leer lo que mide un PNG o un JPEG */
const HEADER = 65_535

async function read(url: string, range?: string): Promise<StopShape> {
  const response = await fetch(url, { headers: range ? { Range: range } : undefined, signal: AbortSignal.timeout(range ? 4000 : 8000), next: { revalidate: false } })
  if (!response.ok) throw new Error(`${response.status}`)
  const { width, height, orientation = 1 } = await sharp(Buffer.from(await response.arrayBuffer()), { failOn: 'none' }).metadata()
  const isTall = height > width * 1.1
  return isTall !== orientation > 4 ? 'tall' : 'wide'
}

/** Una captura de móvil necesita otra piedra: apaisada quedaría recortada. Si no se puede saber, apaisada */
export async function pictureShape(url: string): Promise<StopShape> {
  // Un WebP cortado no se puede leer: entonces se baja entero
  return read(url, `bytes=0-${HEADER}`).catch(() => read(url)).catch(() => 'wide' as const)
}
