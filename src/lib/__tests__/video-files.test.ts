// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { avcCodecs, createMp4, createWebm, isMp4, isWebm, paceOf, readMp4, readWebm, sourceOf, type Packet, type PictureFormat, type SoundFormat } from '../video'
import { av1Codec, avcCodec, hevcCodec } from '../video/footage-file'

const format: PictureFormat = { width: 1280, height: 720, description: Uint8Array.of(1, 0x64, 0, 0x1f, 0xff, 0xe1), color: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } }
const sound: SoundFormat = { rate: 48_000, channels: 2, description: Uint8Array.of(0x11, 0x90), priming: 1_024 }

/** So many pictures at 30 a second, with one that stands on its own every ten. Each is told from the rest by its bytes. */
const pictures = (count: number): Packet[] => Array.from({ length: count }, (_, i) => ({ data: new Uint8Array(40 + (i % 7)).fill(i + 1), time: Math.round((i * 1e6) / 30), duration: 33_333, key: i % 10 === 0 }))
const sounds = (count: number): Packet[] => Array.from({ length: count }, (_, i) => ({ data: new Uint8Array(9).fill(200 + (i % 50)), time: Math.round((i * 1_024 * 1e6) / 48_000), duration: 21_333, key: true }))

const bytesOf = async (file: Blob, { offset, size }: { offset: number; size: number }) => new Uint8Array(await file.slice(offset, offset + size).arrayBuffer())

describe('an MP4', () => {
  it('has every picture where it says it is, and when', async () => {
    const mp4 = createMp4({ total: 1_000, fps: 30, sound: { format: sound, packets: sounds(48) } })
    const packets = pictures(30)
    for (const packet of packets) mp4.add(packet)
    const file = mp4.finish(format)
    expect(isMp4(await bytesOf(file, { offset: 0, size: 12 }))).toBe(true)

    const read = await readMp4(sourceOf(file))
    expect(read.sound).toBe(true)
    expect(read.pictures).toMatchObject({ codec: 'avc1.64001f', description: format.description, width: 1280, height: 720, turn: 0 })
    const { places } = read.pictures!
    expect(places.map(({ time, key }) => [time, key])).toEqual(packets.map(({ time, key }) => [time, key]))
    for (const [i, place] of places.entries()) expect(await bytesOf(file, place)).toEqual(packets[i].data)
  })

  it('tells apart when a picture is decoded and when it is seen', async () => {
    const mp4 = createMp4({ total: 200, fps: 30, sound: null })
    // The third one is needed by the second.
    const [a, b, c, d] = pictures(4)
    for (const packet of [a, { ...c, key: false }, b, d]) mp4.add(packet)
    const { pictures: track, sound: heard } = await readMp4(sourceOf(mp4.finish(format)))
    expect(heard).toBe(false)
    expect(track!.places.map(({ time }) => time)).toEqual([a, c, b, d].map(({ time }) => time))
  })
})

describe('a WebM', () => {
  it('has every picture where it says it is, among its sound', async () => {
    const webm = createWebm({ total: 1_000, fps: 30, sound: { format: sound, packets: sounds(48) } })
    const packets = pictures(30)
    for (const packet of packets) webm.add(packet)
    const file = webm.finish(format)
    expect(isWebm(await bytesOf(file, { offset: 0, size: 12 }))).toBe(true)

    const read = await readWebm(sourceOf(file))
    expect(read.sound).toBe(true)
    expect(read.pictures).toMatchObject({ width: 1280, height: 720 })
    const { places } = read.pictures!
    expect(places.map(({ key }) => key)).toEqual(packets.map(({ key }) => key))
    // It only tells whole ms.
    expect(places.every(({ time }, i) => Math.abs(time - packets[i].time) <= 500)).toBe(true)
    for (const [i, place] of places.entries()) expect(await bytesOf(file, place)).toEqual(packets[i].data)
  })

  it('carries what is seen through each picture', async () => {
    const webm = createWebm({ total: 400, fps: 30, sound: null })
    const packets = pictures(12)
    for (const packet of packets) webm.add(packet, { ...packet, data: new Uint8Array(5).fill(99) })
    const file = webm.finish(format, true)
    const { places, through } = (await readWebm(sourceOf(file))).pictures!
    expect(through).toBe(true)
    expect(places.map(({ key }) => key)).toEqual(packets.map(({ key }) => key))
    for (const [i, place] of places.entries()) expect(await bytesOf(file, place)).toEqual(packets[i].data)
  })

  it('tells how long each picture lasts when they do not go at a pace', async () => {
    const lasting = [40, 90, 200]
    const starts = [0, 40, 130]
    const webm = createWebm({ total: 330, fps: null, sound: null })
    for (const [i, packet] of pictures(3).entries()) webm.add({ ...packet, time: starts[i] * 1_000, duration: lasting[i] * 1_000 })
    const file = webm.finish(format)
    const { places, through } = (await readWebm(sourceOf(file))).pictures!
    expect(through).toBe(false)
    expect(places.map(({ time, key }) => [time / 1_000, key])).toEqual([[0, true], [40, false], [130, false]])
    const bytes = new Uint8Array(await file.arrayBuffer())
    for (const ms of lasting) expect(bytes.some((byte, i) => byte === 0x9b && bytes[i + 1] === 0x81 && bytes[i + 2] === ms)).toBe(true)
  })
})

describe('the pace of an animation', () => {
  it('starts each picture when the one before is over', () => {
    expect(paceOf([50_000, 400_000, 30_000])).toEqual([0, 50_000, 450_000, 480_000])
  })

  it('makes those that nobody would see last as long as in a browser', () => {
    expect(paceOf([0, null, 10_000, 20_000])).toEqual([0, 100_000, 200_000, 300_000, 320_000])
  })
})

describe('the name of a codec', () => {
  it('is read from what it is started with', () => {
    expect(avcCodec(Uint8Array.of(1, 0x4d, 0x40, 0x28))).toBe('avc1.4d4028')
    // Main profile, level 4, as a phone records it.
    expect(hevcCodec(Uint8Array.of(1, 0x01, 0x60, 0, 0, 0, 0xb0, 0, 0, 0, 0, 0, 120))).toBe('hvc1.1.6.L120.b0')
    expect(av1Codec(Uint8Array.of(0x81, 0x08, 0x0c, 0))).toBe('av01.0.08M.08')
    expect(av1Codec(Uint8Array.of(0x81, 0x0d, 0x4c, 0))).toBe('av01.0.13M.10')
  })

  it('asks for no more than what the size and the pace need', () => {
    expect([[1280, 720, 30], [1920, 1080, 30], [1920, 1080, 60], [2560, 1440, 30], [3840, 2160, 30], [3840, 2160, 60], [3840, 2160, 90]].map(([w, h, fps]) => avcCodecs(w, h, fps)[0])).toEqual([
      'avc1.64001f',
      'avc1.640028',
      'avc1.64002a',
      'avc1.640032',
      'avc1.640033',
      'avc1.640034',
      'avc1.64003c',
    ])
  })
})
