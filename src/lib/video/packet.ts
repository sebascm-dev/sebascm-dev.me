// What a video is made of once it is compressed.

/** A picture, or a little sound, as its codec leaves it. Times are in µs. */
export type Packet = {
  data: Uint8Array
  time: number
  duration: number
  /** Nothing before it is needed to see it. */
  key: boolean
}

/** What a player needs to know to show the pictures of a track, or to have its sound heard. */
export type PictureFormat = {
  width: number
  height: number
  /** What its codec wants to be started with. */
  description: Uint8Array | null
  color: VideoColorSpaceInit | null
}
export type SoundFormat = {
  rate: number
  channels: number
  description: Uint8Array
  /** Samples its codec puts before the first one that is to be heard. */
  priming: number
}

/** The numbers with which every container tells colours. */
const PRIMARIES: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }
const TRANSFERS: Record<string, number> = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13, pq: 16, hlg: 18 }
const MATRICES: Record<string, number> = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 }
/** What nobody has told. */
const UNKNOWN = 2

export const colorCodes = ({ primaries, transfer, matrix, fullRange }: VideoColorSpaceInit) => ({
  primaries: PRIMARIES[primaries ?? ''] ?? UNKNOWN,
  transfer: TRANSFERS[transfer ?? ''] ?? UNKNOWN,
  matrix: MATRICES[matrix ?? ''] ?? UNKNOWN,
  full: fullRange ?? false,
})
