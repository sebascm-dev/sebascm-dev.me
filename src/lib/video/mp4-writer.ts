// Writes an MP4, with pictures and sound. What tells where everything is goes
// first, so that it can be played before all of it has arrived.

import { ascii, join, lengthOf, table, u16, u32, u8, uint, type Bytes } from './bytes'
import { colorCodes, type Packet, type PictureFormat, type SoundFormat } from './packet'

const box = (type: string, ...content: Uint8Array[]): Bytes => join(u32(8 + lengthOf(content)), ascii(type), ...content)
/** One that tells which version of itself it is. */
const full = (type: string, flags: number, ...content: Uint8Array[]): Bytes => box(type, u32(flags), ...content)
const zeros = (size: number) => new Uint8Array(size)

/** Ticks of a second for the whole film: a millisecond each. */
const CLOCK = 1_000
const MICRO = 1_000_000
/** 1, as a fixed point number. */
const ONE = 0x10000
const MATRIX = table([ONE, 0, 0, 0, ONE, 0, 0, 0, 0x40000000])
/** From here on, places need more than 32 bits. */
const FAR = 2 ** 32

/** The samples of a track, as its tables tell them. Their times are in ticks of the track. */
type Track = {
  /** Ticks of a second. */
  scale: number
  sizes: number[]
  times: number[]
  /** Ticks the last one lasts. */
  last: number
  /** Which of them, from 1 on, need nothing before them. */
  keys: number[]
  /** Runs of samples that go together: where, from the first byte of all of them, and how many. */
  chunks: { at: number; count: number }[]
}

const createTrack = (scale: number): Track => ({ scale, sizes: [], times: [], last: 0, keys: [], chunks: [] })

/** Values that come many times in a row, told only once. */
function runs(values: number[]): [count: number, value: number][] {
  const found: [number, number][] = []
  for (const value of values) {
    const now = found[found.length - 1]
    if (now?.[1] === value) now[0]++
    else found.push([1, value])
  }
  return found
}

const counted = (type: string, entries: number, ...content: Uint8Array[]) => full(type, 0, u32(entries), ...content)

/** Where each sample is, and when. */
function sampleTables({ sizes, times, last, keys, chunks }: Track, base: number, entry: Bytes) {
  // They come in the order in which they are decoded, which may not be that in which they are seen.
  const decoded = Float64Array.from(times).sort()
  const early = times.reduce((most, time, i) => Math.max(most, decoded[i] - time), 0)
  const lengths = runs(times.map((_, i) => (i + 1 < times.length ? decoded[i + 1] - decoded[i] : last)))
  const waits = runs(times.map((time, i) => time - decoded[i] + early))
  const groups = chunks.flatMap(({ count }, i) => (count === chunks[i - 1]?.count ? [] : [i + 1, count, 1]))
  const places = chunks.map(({ at }) => base + at)
  const far = places[places.length - 1] >= FAR
  const tables = box(
    'stbl',
    counted('stsd', 1, entry),
    counted('stts', lengths.length, table(lengths.flat())),
    ...(early > 0 ? [counted('ctts', waits.length, table(waits.flat()))] : []),
    ...(keys.length < sizes.length ? [counted('stss', keys.length, table(keys))] : []),
    counted('stsc', groups.length / 3, table(groups)),
    full('stsz', 0, u32(0), u32(sizes.length), table(sizes)),
    counted(far ? 'co64' : 'stco', places.length, table(places, far ? 8 : 4)),
  )
  return { tables, early }
}

type Kind = { handler: string; header: Bytes; /** On the screen, in px. */ width: number; height: number; volume: number }
const PICTURES = { handler: 'vide', header: full('vmhd', 1, zeros(8)), volume: 0 }
const SOUND: Kind = { handler: 'soun', header: full('smhd', 0, zeros(4)), width: 0, height: 0, volume: 0x100 }

/** @param late Ticks of the track that come before what is seen, or heard, first. */
function trackBox(id: number, track: Track, total: number, late: number, base: number, entry: Bytes, { handler, header, width, height, volume }: Kind): Bytes {
  const { tables, early } = sampleTables(track, base, entry)
  const lasts = Math.max(...track.times) + track.last
  const start = late + early
  return box(
    'trak',
    full('tkhd', 3, zeros(8), u32(id), zeros(4), u32(total), zeros(12), u16(volume), zeros(2), MATRIX, u32(width * ONE), u32(height * ONE)),
    ...(start > 0 ? [box('edts', counted('elst', 1, u32(total), u32(start), u32(ONE)))] : []),
    box(
      'mdia',
      // 0x55c4 is how it is told that it is in no language.
      full('mdhd', 0, zeros(8), u32(track.scale), u32(lasts), u16(0x55c4), zeros(2)),
      full('hdlr', 0, zeros(4), ascii(handler), zeros(12), u8(0)),
      box('minf', header, box('dinf', counted('dref', 1, full('url ', 1))), tables),
    ),
  )
}

function pictureEntry({ width, height, description, color }: PictureFormat): Bytes {
  const codes = color && colorCodes(color)
  return box(
    'avc1',
    zeros(6),
    u16(1),
    zeros(16),
    u16(width),
    u16(height),
    u32(72 * ONE),
    u32(72 * ONE),
    zeros(4),
    u16(1),
    zeros(32),
    u16(24),
    u16(0xffff),
    box('avcC', description ?? zeros(0)),
    ...(codes ? [box('colr', ascii('nclx'), u16(codes.primaries), u16(codes.transfer), u16(codes.matrix), u8(codes.full ? 0x80 : 0))] : []),
    box('pasp', u32(1), u32(1)),
  )
}

/** Something of a stream, with its length in as many bytes as there may be. */
const descriptor = (tag: number, ...content: Uint8Array[]): Bytes => join(u8(tag, 0x80, 0x80, 0x80, lengthOf(content)), ...content)

const soundEntry = ({ rate, channels, description }: SoundFormat, bitrate: number): Bytes =>
  box(
    'mp4a',
    zeros(6),
    u16(1),
    zeros(8),
    u16(channels),
    u16(16),
    zeros(4),
    u32(rate * ONE),
    full('esds', 0, descriptor(3, u16(0), u8(0), descriptor(4, u8(0x40, 0x15), zeros(3), u32(bitrate), u32(bitrate), descriptor(5, description)), descriptor(6, u8(2)))),
  )

/**
 * An MP4 in the making. Pictures are added as they come; the sound is there
 * from the start, and goes among them.
 *
 * @param total Ms the film lasts.
 * @param fps Pictures of a second.
 */
export function createMp4({ total, fps, sound }: { total: number; fps: number; sound: { format: SoundFormat; packets: Packet[] } | null }) {
  const pictures = createTrack(fps * 1_000)
  const audio = sound && createTrack(sound.format.rate)
  /** All the samples, one after the other. */
  const parts: Blob[] = []
  let size = 0
  let group: Packet[] = []
  let heard = 0

  const write = (track: Track, packets: Packet[]) => {
    if (packets.length === 0) return
    track.chunks.push({ at: size, count: packets.length })
    for (const { data, time, duration, key } of packets) {
      track.sizes.push(data.length)
      track.times.push(Math.round((time * track.scale) / MICRO))
      track.last = Math.round((duration * track.scale) / MICRO)
      if (key) track.keys.push(track.sizes.length)
      size += data.length
    }
    parts.push(new Blob(packets.map(({ data }) => data as Bytes)))
  }

  /** Writes the pictures that were waiting, and what is heard with them. */
  const flush = (until: number) => {
    write(pictures, group)
    group = []
    if (!sound || !audio) return
    const from = heard
    while (heard < sound.packets.length && sound.packets[heard].time < until) heard++
    write(audio, sound.packets.slice(from, heard))
  }

  return {
    add(packet: Packet) {
      if (packet.key && group.length > 0) flush(packet.time)
      group.push(packet)
    },
    finish(format: PictureFormat): Blob {
      flush(Infinity)
      const type = box('ftyp', ascii('isom'), u32(0x200), ascii('isomiso2avc1mp41'))
      const bitrate = sound ? Math.round((lengthOf(sound.packets.map(({ data }) => data)) * 8 * 1_000) / total) : 0
      /** How long it is does not depend on where things are, as long as they are not far. */
      const head = (base: number) =>
        box(
          'moov',
          full('mvhd', 0, zeros(8), u32(CLOCK), u32(total), u32(ONE), u16(0x100), zeros(10), MATRIX, zeros(24), u32(3)),
          trackBox(1, pictures, total, 0, base, pictureEntry(format), { ...PICTURES, width: format.width, height: format.height }),
          ...(sound && audio?.sizes.length ? [trackBox(2, audio, total, sound.format.priming, base, soundEntry(sound.format, bitrate), SOUND)] : []),
        )
      const large = size + 8 >= FAR
      const data = large ? join(u32(1), ascii('mdat'), uint(size + 16, 8)) : join(u32(size + 8), ascii('mdat'))
      let base = 0
      // Going far takes more room, which may in turn take something else far.
      for (let tries = 0; tries < 3; tries++) base = type.length + head(base).length + data.length
      return new Blob([type, head(base), data, ...parts], { type: 'video/mp4' })
    },
  }
}
