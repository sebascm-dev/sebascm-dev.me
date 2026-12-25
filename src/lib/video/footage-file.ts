// What a video file says of itself: how to decode its pictures, and where each
// of them is.

/** A picture inside of a file, still compressed. */
export type Place = {
  offset: number
  size: number
  /** When it is seen, in µs. Some are only there for others to be decoded, and have it before the start. */
  time: number
  key: boolean
}

export type PictureTrack = {
  /** As a `VideoDecoder` wants it. */
  codec: string
  description: Uint8Array | undefined
  width: number
  height: number
  /** Degrees it has to be turned, clockwise, to be seen upright. */
  turn: 0 | 90 | 180 | 270
  /** Whether its pictures may be seen through. How much of each one there is goes apart, and is not told here. */
  through: boolean
  /** In the order in which they are decoded. */
  places: Place[]
}

export type FootageFile = { pictures: PictureTrack | null; /** Whether there is something to hear in it. */ sound: boolean }

const hex = (value: number, digits = 2) => value.toString(16).padStart(digits, '0')
const two = (value: number) => String(value).padStart(2, '0')

/** Names of the codecs, as told by what they are started with. */
export const avcCodec = (config: Uint8Array): string => `avc1.${hex(config[1])}${hex(config[2])}${hex(config[3])}`

export function hevcCodec(config: Uint8Array): string {
  const [, profile, ...rest] = config
  const flags = rest.slice(0, 4)
  // Told from the last bit to the first one.
  const compatible = flags.reduce((bits, byte) => bits + byte.toString(2).padStart(8, '0'), '')
  const constraints = rest.slice(4, 10)
  while (constraints.at(-1) === 0) constraints.pop()
  return [
    `hvc1.${['', 'A', 'B', 'C'][profile >> 6]}${profile & 0x1f}`,
    parseInt([...compatible].reverse().join(''), 2).toString(16),
    `${profile & 0x20 ? 'H' : 'L'}${rest[10]}`,
    ...constraints.map((byte) => byte.toString(16)),
  ].join('.')
}

export function av1Codec(config: Uint8Array): string {
  const [, levels, flags] = config
  const depth = flags & 0x40 ? (flags & 0x20 ? 12 : 10) : 8
  return `av01.${levels >> 5}.${two(levels & 0x1f)}${flags & 0x80 ? 'H' : 'M'}.${two(depth)}`
}

export const vp9Codec = (profile: number, level: number, depth: number): string => `vp09.${two(profile)}.${two(level)}.${two(depth)}`
