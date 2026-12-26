// @vitest-environment node
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pictureShape } from '../picture-shape'

/** Con ruido, para que pese más que el trozo que se lee primero */
const picture = (width: number, height: number, format: 'webp' | 'png') =>
  sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } }).toFormat(format, { quality: 95 }).toBuffer()

/** Un servidor que atiende a `Range`, como el de las imágenes */
function serve(file: Buffer) {
  const request = vi.fn(async (_url: string, { headers }: { headers?: { Range?: string } } = {}) => {
    const last = headers?.Range?.match(/-(\d+)$/)?.[1]
    return new Response(new Uint8Array(last ? file.subarray(0, Number(last) + 1) : file), { status: last ? 206 : 200 })
  })
  vi.stubGlobal('fetch', request)
  return request
}

describe('forma de una captura', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([['tall', 300, 520], ['wide', 520, 300]] as const)('reconoce una %s en WebP aunque no quepa en el primer trozo', async (shape, width, height) => {
    const file = await picture(width, height, 'webp')
    expect(file.length).toBeGreaterThan(65_536)
    serve(file)
    expect(await pictureShape('https://r2/a.webp')).toBe(shape)
  })

  it('con un PNG le basta el principio', async () => {
    const request = serve(await picture(300, 520, 'png'))
    expect(await pictureShape('https://r2/a.png')).toBe('tall')
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('si no se puede leer, apaisada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })))
    expect(await pictureShape('https://r2/no.webp')).toBe('wide')
  })
})
