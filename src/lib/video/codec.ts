// With what a video is compressed, so that it looks as it should and any
// player can cope with it.

/** What a player must be able to do at each level of H.264: squares of 16 px of a picture, and of a second. */
const LEVELS: [level: number, picture: number, second: number][] = [
  [31, 3_600, 108_000],
  [32, 5_120, 216_000],
  [40, 8_192, 245_760],
  [42, 8_704, 522_240],
  [50, 22_080, 589_824],
  [51, 36_864, 983_040],
  [52, 36_864, 2_073_600],
  [60, 139_264, 4_177_920],
  [61, 139_264, 8_355_840],
  [62, 139_264, 16_711_680],
]

/** H.264 as most players know it, from what looks best to what everyone can read. */
export function avcCodecs(width: number, height: number, fps: number): string[] {
  const squares = Math.ceil(width / 16) * Math.ceil(height / 16)
  const [level] = LEVELS.find(([, picture, second]) => squares <= picture && squares * fps <= second) ?? LEVELS[LEVELS.length - 1]
  return ['6400', '4d00', '42e0'].map((profile) => `avc1.${profile}${level.toString(16)}`)
}

/** Level of VP9, by its samples of a second. */
export function vp9Codecs(width: number, height: number, fps: number): string[] {
  const rate = width * height * fps
  const level = rate <= 36_864_000 ? 31 : rate <= 83_558_400 ? 40 : rate <= 160_432_128 ? 41 : rate <= 311_951_360 ? 50 : rate <= 588_251_136 ? 51 : rate <= 1_176_502_272 ? 52 : 61
  return [`vp09.00.${level}.08`]
}

/** Bits a pixel takes at 30 pictures a second. */
const BITS = 0.17

/** Bits of a second with which letters and soft backgrounds are seen clean. Twice the pictures do not need twice as much. */
export const bitrateFor = (width: number, height: number, fps: number): number => Math.round(BITS * width * height * 30 * (fps / 30) ** 0.6)
