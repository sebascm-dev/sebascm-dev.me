import type { StopShape } from './project-stops'

const HEADER_BYTES = 4096
const METADATA_BYTES = 65536
const MAX_FILE_BYTES = 4 * 1024 * 1024
const shapeOf = (width: number, height: number, orientation = 1): StopShape =>
  (height > width * 1.1) !== (orientation >= 5 && orientation <= 8) ? 'tall' : 'wide'

/** En WebP el tamaño se guarda antes de los datos de imagen. EXIF puede cambiar la orientación. */
function webpHeader(bytes: Buffer) {
  if (bytes.length < 30 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') return
  const tag = bytes.toString('ascii', 12, 16)
  if (tag === 'VP8X') {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3), exif: (bytes[20] & 8) !== 0 }
  }
  if (tag === 'VP8L' && bytes[20] === 0x2f) {
    const packed = bytes.readUInt32LE(21)
    return { width: 1 + (packed & 0x3fff), height: 1 + ((packed >>> 14) & 0x3fff), exif: false }
  }
  if (tag === 'VP8 ' && bytes.readUIntBE(23, 3) === 0x9d012a) {
    const width = bytes.readUInt16LE(26) & 0x3fff
    const height = bytes.readUInt16LE(28) & 0x3fff
    if (width && height) return { width, height, exif: false }
  }
}

async function read(url: string, limit: number, signal: AbortSignal, range = true) {
  const response = await fetch(url, {
    headers: range ? { Range: `bytes=0-${limit - 1}` } : undefined,
    cache: 'no-store',
    signal,
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`No se pudo leer la imagen (${response.status})`)
  }

  // Algunos servidores ignoran Range. Se cancela el resto sin acumular el archivo en memoria.
  const reader = response.body.getReader()
  const pieces: Buffer[] = []
  let length = 0
  try {
    while (length < limit) {
      const { done, value } = await reader.read()
      if (done) break
      const part = value.subarray(0, limit - length)
      pieces.push(Buffer.from(part))
      length += part.length
    }
    const complete = response.status === 200 && length < limit
    return { bytes: Buffer.concat(pieces, length), complete }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

async function metadata(bytes: Buffer) {
  const { default: sharp } = await import('sharp')
  const { width, height, orientation } = await sharp(bytes, { failOn: 'none' }).metadata()
  return shapeOf(width, height, orientation)
}

/** Lanza si falla la lectura, para que un error temporal de red no se guarde en caché como una forma válida. */
export async function readPictureShape(url: string): Promise<StopShape> {
  const signal = AbortSignal.timeout(2600)
  const first = await read(url, HEADER_BYTES, signal)
  const webp = webpHeader(first.bytes)
  if (webp && !webp.exif) return shapeOf(webp.width, webp.height)

  try {
    return await metadata(first.bytes)
  } catch (error) {
    if (first.complete) throw error
  }

  // JPEG con EXIF grande u otros formatos que guardan los metadatos más lejos.
  if (!webp) {
    const header = await read(url, METADATA_BYTES, signal)
    try {
      return await metadata(header.bytes)
    } catch (error) {
      if (header.complete) throw error
    }
  }

  try {
    return await metadata((await read(url, MAX_FILE_BYTES, signal, false)).bytes)
  } catch (error) {
    if (webp) return shapeOf(webp.width, webp.height)
    throw error
  }
}

export function pictureShape(url: string): Promise<StopShape> {
  return readPictureShape(url).catch(() => 'wide')
}
