// Makes a sound longer or shorter without making it lower or higher, as a
// player does with a video that goes at another speed.

/** Seconds of the pieces the sound is cut into, and how far from its place each may be taken. */
const PIECE = 0.05
const SEARCH = 0.012
/** One of every so many samples is looked at to tell how alike two pieces are. */
const SKIP = 4

/** How alike two stretches of a sound are, the louder the more. */
function likeness(channel: Float32Array, a: number, b: number, length: number): number {
  let sum = 0
  for (let i = 0; i < length; i += SKIP) sum += (channel[a + i] ?? 0) * (channel[b + i] ?? 0)
  return sum
}

/**
 * @param channels Samples of each channel.
 * @param speed Times as fast as it has to go.
 * @param rate Samples of a second.
 */
export function stretch(channels: Float32Array[], speed: number, rate: number): Float32Array<ArrayBuffer>[] {
  const [first] = channels
  if (speed === 1) return channels.map((channel) => channel.slice() as Float32Array<ArrayBuffer>)
  const hop = Math.round((PIECE * rate) / 2)
  const size = 2 * hop
  const reach = Math.round(SEARCH * rate)
  const length = Math.round(first.length / speed)
  const out = channels.map(() => new Float32Array(length))
  // Each piece comes as the one before goes, and together they are always as loud.
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))

  /** Where the last piece was taken from. */
  let last = -hop
  for (let start = -hop; start < length; start += hop) {
    const wanted = Math.round((start + hop) * speed) - hop
    let from = wanted
    if (start > -hop) {
      // What would come after the last piece is what this one has to look like.
      const after = last + hop
      let most = -Infinity
      for (let shift = -reach; shift <= reach; shift += SKIP) {
        const like = channels.reduce((sum, channel) => sum + likeness(channel, after, wanted + shift, hop), 0)
        if (like > most) [most, from] = [like, wanted + shift]
      }
    }
    last = from
    channels.forEach((channel, c) => {
      for (let i = Math.max(0, -start); i < size && start + i < length; i++) {
        const sample = from + i
        if (sample >= 0 && sample < channel.length) out[c][start + i] += channel[sample] * window[i]
      }
    })
  }
  return out
}
