import { describe, it, expect } from 'vitest'
import { choosePalette, compress, createTeller, type Told } from '../video'

/** Undoes what `compress` does, as any reader of GIF would. */
function expand(data: Uint8Array): number[] {
  const bytes: number[] = []
  for (let at = 0; data[at] > 0; at += data[at] + 1) bytes.push(...data.subarray(at + 1, at + 1 + data[at]))
  let bit = 0
  const read = (size: number) => {
    let value = 0
    for (let i = 0; i < size; i++, bit++) value |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << i
    return value
  }
  const out: number[] = []
  let strings: number[][] = []
  let [size, last] = [9, null as number[] | null]
  for (;;) {
    const code = read(size)
    if (code === 257) return out
    if (code === 256) {
      strings = Array.from({ length: 258 }, (_, i) => [i])
      ;[size, last] = [9, null]
      continue
    }
    const string: number[] = strings[code] ?? [...last!, last![0]]
    out.push(...string)
    if (last && strings.length < 4096) strings.push([...last, string[0]])
    if (strings.length === 1 << size && size < 12) size++
    last = string
  }
}

const picture = (width: number, height: number, color: (x: number, y: number) => number[]) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels.set([...color(x, y), 255].slice(0, 4), (y * width + x) * 4)
  return pixels
}

describe('strings of pixels', () => {
  it('come back as they were', () => {
    const few = Uint8Array.from({ length: 5_000 }, (_, i) => (i * i) % 7)
    // More than fit in a table, so that it has to start again.
    const many = Uint8Array.from({ length: 60_000 }, (_, i) => (Math.imul(i, 2654435761) >>> 24) & 255)
    for (const pixels of [Uint8Array.of(3), new Uint8Array(1_000), few, many]) expect(expand(compress(pixels))).toEqual([...pixels])
    expect(compress(new Uint8Array(100_000)).length).toBeLessThan(700)
  })
})

describe('a palette', () => {
  it('keeps flat colours as they are, and has some for the rest', () => {
    const pixels = picture(64, 64, (x, y) => (y < 20 ? [250, 251, 253] : y < 30 ? [15, 18, 32] : [x * 4, 80, 255 - x * 4]))
    const palette = choosePalette([pixels])
    const colors = Array.from({ length: 255 }, (_, i) => [...palette.subarray(i * 3, i * 3 + 3)].join())
    expect(colors).toContain('250,251,253')
    expect(colors).toContain('15,18,32')
    expect(new Set(colors).size).toBeGreaterThan(50)
  })
})

describe('a picture after another', () => {
  const [WIDTH, HEIGHT] = [100, 60]
  const still = (x: number, y: number) => (x < 40 ? [20, 120, 240] : [x * 2, y * 2, 90])
  const shot = (color: (x: number, y: number) => number[], delay = 4) => ({ pixels: picture(WIDTH, HEIGHT, color), delay })
  const tell = (through: boolean, ...stretches: { pixels: Uint8ClampedArray; delay: number }[][]) => {
    const teller = createTeller(WIDTH, HEIGHT, through)
    return [...stretches.flatMap((pictures) => teller.tell(pictures)), ...teller.finish()]
  }
  const placeOf = ({ x, y, width, height }: Told) => [x, y, width, height]

  /** What a player shows once it has gone through some of them: a colour for each pixel, or null where there is nothing. */
  const play = (told: Told[]) => {
    const screen: (number[] | null)[] = new Array(WIDTH * HEIGHT).fill(null)
    told.forEach(({ x, y, width, height, pixels, palette }, n) => {
      const before = told[n - 1]
      if (before?.clear) for (let row = 0; row < before.height; row++) screen.fill(null, (before.y + row) * WIDTH + before.x, (before.y + row) * WIDTH + before.x + before.width)
      for (let i = 0; i < width * height; i++) if (pixels[i] !== 255) screen[(y + Math.floor(i / width)) * WIDTH + x + (i % width)] = [...palette.subarray(pixels[i] * 3, pixels[i] * 3 + 3)]
    })
    return screen
  }

  it('only tells what is not as it was, and one that is the same as the one before is that one for longer', () => {
    const moved = shot((x, y) => (x >= 10 && x < 20 && y >= 5 && y < 9 ? [150, 60, 90] : still(x, y)))
    const told = tell(false, [shot(still), shot(still, 5)], [shot(still), moved])
    expect(told.map(placeOf)).toEqual([[0, 0, WIDTH, HEIGHT], [10, 5, 10, 4]])
    expect(told.map(({ delay }) => delay)).toEqual([13, 4])
    expect(told.some(({ clear }) => clear)).toBe(false)
  })

  it('chooses new colours for what changes', () => {
    const [, second] = tell(false, [shot(still)], [shot((x, y) => (y < 30 ? [255 - x, 255 - y * 4, x * 2] : still(x, y)))])
    expect(placeOf(second)).toEqual([0, 0, WIDTH, 30])
    const drawn = play([second])
    for (const [x, y] of [[5, 5], [50, 20], [95, 28]]) drawn[y * WIDTH + x]!.forEach((value, c) => expect(Math.abs(value - [255 - x, 255 - y * 4, x * 2][c])).toBeLessThan(16))
  })

  it('looks like what it was, seen from some way away', () => {
    const drawn = play(tell(false, [shot(still)]))
    for (const [left, top] of [[0, 0], [40, 0], [60, 24], [84, 40]]) {
      const [seen, meant] = [[0, 0, 0], [0, 0, 0]]
      for (let y = top; y < top + 16; y++)
        for (let x = left; x < left + 16; x++) {
          still(x, y).forEach((value, c) => (meant[c] += value / 256))
          drawn[y * WIDTH + x]!.forEach((value, c) => (seen[c] += value / 256))
        }
      seen.forEach((value, c) => expect(Math.abs(value - meant[c])).toBeLessThan(5))
    }
  })

  it('takes away what is no longer there when it may be seen through', () => {
    const block = (from: number) => shot((x, y) => (x >= from && x < from + 20 && y >= 10 && y < 30 ? [200, 90, 40, 255] : [0, 0, 0, 0]))
    const grown = shot((x, y) => (x >= 10 && x < 40 && y >= 10 && y < 30 ? [200, 90, 40, 255] : [0, 0, 0, 0]))
    const there = (told: Told[], from: number, to: number) => play(told).every((color, i) => (color !== null) === (i % WIDTH >= from && i % WIDTH < to && i >= 10 * WIDTH && i < 30 * WIDTH))

    // It grows, moves, and is gone; each time, for as long as it was told.
    const told = tell(true, [block(10), grown], [block(30), block(30), shot(() => [0, 0, 0, 0])])
    expect(told.map(({ clear }) => clear)).toEqual([false, true, true, false])
    expect(told.map(({ delay }) => delay)).toEqual([4, 4, 8, 4])
    expect(there(told.slice(0, 1), 10, 30)).toBe(true)
    expect(there(told.slice(0, 2), 10, 40)).toBe(true)
    expect(there(told.slice(0, 3), 30, 50)).toBe(true)
    expect(play(told).every((color) => color === null)).toBe(true)
  })

  it('makes a soft shadow out of dots', () => {
    const drawn = play(tell(true, [shot((x) => [0, 0, 0, x < 50 ? 128 : 0])]))
    const dots = (from: number) => drawn.filter((color, i) => color !== null && i % WIDTH >= from && i % WIDTH < from + 50).length / (50 * HEIGHT)
    expect(dots(0)).toBeCloseTo(0.5, 1)
    expect(dots(50)).toBe(0)
  })
})
