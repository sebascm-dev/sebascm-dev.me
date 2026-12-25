// Writes a WebM, with pictures and sound. Its pictures may be seen through, and
// then each of them carries another one that tells how much.

import { ascii, join, lengthOf, u16, u8, uint, type Bytes } from './bytes'
import { colorCodes, type Packet, type PictureFormat, type SoundFormat } from './packet'

/** Its size, in as few bytes as it fits. */
function sizeOf(size: number): Bytes {
  let length = 1
  while (size >= 2 ** (7 * length) - 1) length++
  const bytes = uint(size, length)
  bytes[0] |= 0x100 >> length
  return bytes
}

const idOf = (id: number): Bytes => uint(id, Math.ceil((32 - Math.clz32(id)) / 8))
const opening = (id: number, size: number): Bytes => join(idOf(id), sizeOf(size))
const element = (id: number, ...content: Uint8Array[]): Bytes => join(opening(id, lengthOf(content)), ...content)
/** A number, in as few bytes as it fits. */
const number = (id: number, value: number): Bytes => element(id, uint(value, Math.max(1, Math.ceil(Math.log2(value + 1) / 8))))
/** One that takes the same room whatever it is. */
const place = (id: number, value: number): Bytes => element(id, uint(value, 8))

function float(id: number, value: number): Bytes {
  const bytes = new Uint8Array(8)
  new DataView(bytes.buffer).setFloat64(0, value)
  return element(id, bytes)
}

const ID = { segment: 0x18538067, info: 0x1549a966, tracks: 0x1654ae6b, cues: 0x1c53bb6b, cluster: 0x1f43b675 }
/** Ns of a tick: times are told in ms. */
const TICK = 1_000_000
const NANO = 1_000_000_000
/** Ns of sound a player goes back to be sure of what is heard after a jump. */
const PREROLL = 80_000_000
const [PICTURES, SOUND] = [1, 2]

const ms = (micro: number) => Math.round(micro / 1_000)

/** @param after Ms since its cluster started. */
const blockHead = (track: number, after: number, key: boolean): Bytes => join(sizeOf(track), u16(after), u8(key ? 0x80 : 0))

const MATROSKA = element(0x1a45dfa3, number(0x4286, 1), number(0x42f7, 1), number(0x42f2, 4), number(0x42f3, 8), element(0x4282, ascii('webm')), number(0x4287, 4), number(0x4285, 2))

/**
 * A WebM in the making. Pictures are added as they come, each with what is seen
 * through it if there is anything; the sound is there from the start, and goes
 * among them.
 *
 * @param total Ms the film lasts.
 * @param fps Pictures of a second, or null when each one lasts what it says.
 */
export function createWebm({ total, fps, sound }: { total: number; fps: number | null; sound: { format: SoundFormat; packets: Packet[] } | null }) {
  const parts: Blob[] = []
  /** When each cluster starts, in ms, and where. */
  const clusters: { time: number; at: number }[] = []
  let size = 0
  let group: { packet: Packet; veil: Packet | null }[] = []
  let heard = 0

  const flush = (until: number) => {
    if (group.length === 0) return
    const start = ms(group[0].packet.time)
    const content: Uint8Array[] = [number(0xe7, start)]
    const listen = (to: number) => {
      while (sound && heard < sound.packets.length && sound.packets[heard].time < to) {
        const { data, time } = sound.packets[heard++]
        content.push(opening(0xa3, 4 + data.length), blockHead(SOUND, ms(time) - start, true), data)
      }
    }
    for (const { packet, veil } of group) {
      const { data, time, duration, key } = packet
      listen(time)
      if (!veil && fps) {
        content.push(opening(0xa3, 4 + data.length), blockHead(PICTURES, ms(time) - start, key), data)
        continue
      }
      const told = [element(0xa1, blockHead(PICTURES, ms(time) - start, false), data)]
      if (veil) told.push(element(0x75a1, element(0xa6, number(0xee, 1), element(0xa5, veil.data))))
      if (!fps) told.push(number(0x9b, ms(time + duration) - ms(time)))
      // Without what it needs from before, it is told to stand on its own.
      if (!key) told.push(element(0xfb, uint(-Math.max(1, ms(duration)), 2)))
      content.push(element(0xa0, ...told))
    }
    listen(until)
    clusters.push({ time: start, at: size })
    const length = lengthOf(content)
    const cluster = [opening(ID.cluster, length), ...content]
    size += lengthOf(cluster)
    parts.push(new Blob(cluster as Bytes[]))
    group = []
  }

  return {
    add(packet: Packet, veil: Packet | null = null) {
      if (packet.key && group.length > 0) flush(packet.time)
      group.push({ packet, veil })
    },
    finish({ width, height, color }: PictureFormat, veiled = false): Blob {
      flush(Infinity)
      const codes = color && colorCodes(color)
      const info = element(ID.info, number(0x2ad7b1, TICK), float(0x4489, total), element(0x4d80, ascii('KUVO')), element(0x5741, ascii('KUVO')))
      const pictures = element(
        0xae,
        number(0xd7, PICTURES),
        number(0x73c5, PICTURES),
        number(0x83, 1),
        number(0x9c, 0),
        element(0x86, ascii('V_VP9')),
        ...(fps ? [number(0x23e383, Math.round(NANO / fps))] : []),
        ...(veiled ? [number(0x55ee, 1)] : []),
        element(
          0xe0,
          number(0xb0, width),
          number(0xba, height),
          ...(veiled ? [number(0x53c0, 1)] : []),
          ...(codes ? [element(0x55b0, number(0x55b1, codes.matrix), number(0x55b9, codes.full ? 2 : 1), number(0x55ba, codes.transfer), number(0x55bb, codes.primaries))] : []),
        ),
      )
      const audio =
        sound &&
        element(
          0xae,
          number(0xd7, SOUND),
          number(0x73c5, SOUND),
          number(0x83, 2),
          number(0x9c, 0),
          element(0x86, ascii('A_OPUS')),
          element(0x63a2, sound.format.description),
          number(0x56aa, Math.round((sound.format.priming * NANO) / sound.format.rate)),
          number(0x56bb, PREROLL),
          element(0xe1, float(0xb5, sound.format.rate), number(0x9f, sound.format.channels)),
        )
      const tracks = element(ID.tracks, pictures, ...(audio ? [audio] : []))
      /** Places are told from the start of what goes in the segment. */
      const cues = (base: number) => element(ID.cues, ...clusters.map(({ time, at }) => element(0xbb, number(0xb3, time), element(0xb7, number(0xf7, PICTURES), place(0xf1, base + at)))))
      const seek = (positions: [number, number][]) => element(0x114d9b74, ...positions.map(([id, at]) => element(0x4dbb, element(0x53ab, idOf(id)), place(0x53ac, at))))
      const [index, headed] = [cues(0).length, seek([[ID.info, 0], [ID.tracks, 0], [ID.cues, 0]]).length]
      const base = headed + info.length + tracks.length + index
      const head = join(seek([[ID.info, headed], [ID.tracks, headed + info.length], [ID.cues, headed + info.length + tracks.length]]), info, tracks, cues(base))
      return new Blob([MATROSKA, opening(ID.segment, head.length + size), head, ...parts], { type: 'video/webm' })
    },
  }
}
