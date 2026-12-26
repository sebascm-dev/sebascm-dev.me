import sharp from 'sharp'
import type { StopShape } from './project-stops'

/** Con el principio del archivo basta para leer lo que mide */
const HEADER = 65_535

/** Una captura de móvil necesita otra piedra: apaisada quedaría recortada. Si no se puede saber, apaisada */
export async function pictureShape(url: string): Promise<StopShape> {
  try {
    const response = await fetch(url, { headers: { Range: `bytes=0-${HEADER}` }, signal: AbortSignal.timeout(4000), next: { revalidate: false } })
    if (!response.ok) return 'wide'
    const { width, height, orientation = 1 } = await sharp(Buffer.from(await response.arrayBuffer()), { failOn: 'none' }).metadata()
    const isTall = height > width * 1.1
    return isTall !== orientation > 4 ? 'tall' : 'wide'
  } catch {
    return 'wide'
  }
}
