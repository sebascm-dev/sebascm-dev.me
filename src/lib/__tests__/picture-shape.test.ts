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
    const request = serve(file)
    expect(await pictureShape('https://r2/a.webp')).toBe(shape)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][1]?.headers?.Range).toBe('bytes=0-4095')
  })

  it('lee el tamaño de un WebP sin pérdida y de uno con transparencia', async () => {
    const lossless = await sharp(randomBytes(360 * 240 * 3), {
      raw: { width: 360, height: 240, channels: 3 },
    }).webp({ lossless: true }).toBuffer()
    const alpha = await sharp(randomBytes(240 * 360 * 4), {
      raw: { width: 240, height: 360, channels: 4 },
    }).webp().toBuffer()
    for (const [file, shape] of [[lossless, 'wide'], [alpha, 'tall']] as const) {
      expect(file.length).toBeGreaterThan(4096)
      const request = serve(file)
      expect(await pictureShape('https://r2/a.webp')).toBe(shape)
      expect(request).toHaveBeenCalledTimes(1)
    }
  })

  it('cancela el cuerpo cuando un servidor ignora Range', async () => {
    const file = await picture(300, 520, 'webp')
    const cancel = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(file.subarray(0, 4096))
      },
      cancel,
    }))))
    expect(await pictureShape('https://r2/a.webp')).toBe('tall')
    expect(cancel).toHaveBeenCalledTimes(1)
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
