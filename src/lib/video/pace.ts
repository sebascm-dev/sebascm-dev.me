// When each picture of an animation is seen.

/** Up to this long, in µs, nobody would see a picture: browsers take it for a mistake, and make it last a tenth of a second. */
const MISTAKE = 10_000
const USUAL = 100_000

/**
 * The moment at which each picture comes and, after them, the one at which the
 * last of them is over.
 *
 * @param durations What each picture says that it lasts, in µs.
 */
export function paceOf(durations: (number | null)[]): number[] {
  const moments = [0]
  for (const duration of durations) moments.push(moments[moments.length - 1] + (duration !== null && duration > MISTAKE ? duration : USUAL))
  return moments
}
