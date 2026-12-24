// Moving pictures for places where nothing else moves: 255 colours, and a
// pixel is either there or not. Everything is done so that what stands still
// takes no room, and so that few colours look like many.

import { ascii, join, u8, type Bytes } from './bytes'

/** Colours of a palette; the last one is for what is not drawn. */
const COLORS = 255
const CLEAR = 255

/** Three bytes for each colour. */
export type Palette = Uint8Array

// ─── Colours ────────────────────────────────────────────────────────────────

/** Part of the pixels a colour needs to be kept as it is, and how many of those there can be. */
const FLAT = { share: 0.002, most: 64 }
/** Bits of each colour with which they are counted. */
const BITS = 5
const SIDE = 1 << BITS

/** How many pixels there are of each kind of colour, and what they add up to. */
type Bins = { count: Float64Array; sum: Float64Array[]; square: Float64Array }
/** A stretch of kinds of colours, both ends in it. */
type Bucket = { low: number[]; high: number[]; count: number; spread: number }

const binOf = (r: number, g: number, b: number) => (r << (2 * BITS)) | (g << BITS) | b

function measure({ count, sum, square }: Bins, low: number[], high: number[]): Bucket {
  let [n, s, r, g, b] = [0, 0, 0, 0, 0]
  for (let i = low[0]; i <= high[0]; i++)
    for (let j = low[1]; j <= high[1]; j++)
      for (let k = low[2]; k <= high[2]; k++) {
        const bin = binOf(i, j, k)
        if (count[bin] === 0) continue
        n += count[bin]
        s += square[bin]
        r += sum[0][bin]
        g += sum[1][bin]
        b += sum[2][bin]
      }
  return { low, high, count: n, spread: n === 0 ? 0 : s - (r * r + g * g + b * b) / n }
}

/** The best way to cut a bucket in two, or null when it is a single kind. */
function cut(bins: Bins, bucket: Bucket): [Bucket, Bucket] | null {
  let best: [Bucket, Bucket] | null = null
  let least = bucket.spread
  for (let axis = 0; axis < 3; axis++) {
    for (let at = bucket.low[axis]; at < bucket.high[axis]; at++) {
      const first = measure(bins, bucket.low, bucket.high.map((v, i) => (i === axis ? at : v)))
      const second = measure(bins, bucket.low.map((v, i) => (i === axis ? at + 1 : v)), bucket.high)
      if (first.count === 0 || second.count === 0) continue
      const spread = first.spread + second.spread
      if (spread < least) [best, least] = [[first, second], spread]
    }
  }
  return best
}

/**
 * The colours with which some pictures look the most like they are. Those of
 * large flat areas are kept as they are.
 *
 * @param pictures Pixels of four bytes; those that are seen through do not count.
 */
export function choosePalette(pictures: Uint8ClampedArray[]): Palette {
  const exact = new Map<number, number>()
  let total = 0
  for (const pixels of pictures) {
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue
      const color = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]
      exact.set(color, (exact.get(color) ?? 0) + 1)
      total++
    }
  }
  const flat = [...exact]
    .filter(([, count]) => count > total * FLAT.share)
    .sort((a, b) => b[1] - a[1])
    .slice(0, FLAT.most)
    .map(([color]) => color)
  for (const color of flat) exact.delete(color)

  const bins: Bins = { count: new Float64Array(SIDE ** 3), sum: [0, 1, 2].map(() => new Float64Array(SIDE ** 3)), square: new Float64Array(SIDE ** 3) }
  for (const [color, count] of exact) {
    const rgb = [color >> 16, (color >> 8) & 255, color & 255]
    const bin = binOf(rgb[0] >> (8 - BITS), rgb[1] >> (8 - BITS), rgb[2] >> (8 - BITS))
    bins.count[bin] += count
    rgb.forEach((value, i) => {
      bins.sum[i][bin] += value * count
      bins.square[bin] += value * value * count
    })
  }

  const buckets = exact.size > 0 ? [measure(bins, [0, 0, 0], [SIDE - 1, SIDE - 1, SIDE - 1])] : []
  while (buckets.length > 0 && buckets.length < COLORS - flat.length) {
    buckets.sort((a, b) => a.spread - b.spread)
    const widest = buckets.pop()!
    const halves = widest.spread > 0 ? cut(bins, widest) : null
    if (halves) buckets.push(...halves)
    else {
      buckets.unshift({ ...widest, spread: 0 })
      if (buckets.every(({ spread }) => spread === 0)) break
    }
  }

  const palette = new Uint8Array(3 * (COLORS + 1))
  flat.forEach((color, i) => palette.set([color >> 16, (color >> 8) & 255, color & 255], i * 3))
  buckets.forEach(({ low, high, count }, n) => {
    const mean = [0, 0, 0]
    for (let i = low[0]; i <= high[0]; i++) for (let j = low[1]; j <= high[1]; j++) for (let k = low[2]; k <= high[2]; k++) bins.sum.forEach((sum, axis) => (mean[axis] += sum[binOf(i, j, k)]))
    palette.set(mean.map((value) => Math.round(value / count)), (flat.length + n) * 3)
  })
  return palette
}

// ─── From many colours to few ───────────────────────────────────────────────

/** How much each of red, green and blue is noticed. */
const WEIGHT = [2, 4, 1.5]
/** Bits of each colour with which its pair is looked up. */
const FINE = 6
/** Part of the way between two colours that is worth telling. */
const SURE = 0.04

/** The order in which the pixels of a square of 8 change to the other colour. */
const ORDER = Array.from({ length: 64 }, (_, i) => {
  const [x, y] = [i & 7, i >> 3]
  let value = 0
  for (let bit = 0; bit < 3; bit++) value |= ((((x ^ y) >> bit) & 1) << (5 - 2 * bit)) | (((y >> bit) & 1) << (4 - 2 * bit))
  return (value + 0.5) / 64
})

/** Tells the colour of a palette for a pixel, given its turn in the order of its square. */
type Picker = (r: number, g: number, b: number, order: number) => number

/** Any colour is told by dots of the two of the palette between which it is. */
export function createPicker(palette: Palette): Picker {
  const known = new Uint8Array(1 << (3 * FINE))
  /** For each kind of colour, the nearest one and the other one. */
  const pairs = new Uint8Array(2 << (3 * FINE))
  const used = palette.length / 3 - 1
  const find = (cell: number) => {
    const half = 1 << (7 - FINE)
    const color = [cell >> (2 * FINE), (cell >> FINE) & 63, cell & 63].map((value) => (value << (8 - FINE)) + half)
    let [near, least] = [0, Infinity]
    for (let i = 0; i < used; i++) {
      let far = 0
      for (let c = 0; c < 3; c++) far += WEIGHT[c] * (color[c] - palette[i * 3 + c]) ** 2
      if (far < least) [near, least] = [i, far]
    }
    let [other, error] = [near, least]
    for (let i = 0; i < used; i++) {
      let [along, long] = [0, 0]
      for (let c = 0; c < 3; c++) {
        const way = palette[i * 3 + c] - palette[near * 3 + c]
        along += WEIGHT[c] * way * (color[c] - palette[near * 3 + c])
        long += WEIGHT[c] * way * way
      }
      if (long === 0 || along <= 0) continue
      const part = Math.min(0.5, along / long)
      // Two colours far apart are seen as dots, however well they add up.
      let off = part * (1 - part) * long * 0.12
      for (let c = 0; c < 3; c++) off += WEIGHT[c] * (color[c] - palette[near * 3 + c] - part * (palette[i * 3 + c] - palette[near * 3 + c])) ** 2
      if (off < error) [other, error] = [i, off]
    }
    known[cell] = 1
    pairs[cell * 2] = near
    pairs[cell * 2 + 1] = other
  }

  return (r, g, b, order) => {
    const cell = ((r >> (8 - FINE)) << (2 * FINE)) | ((g >> (8 - FINE)) << FINE) | (b >> (8 - FINE))
    if (known[cell] === 0) find(cell)
    const near = pairs[cell * 2]
    const other = pairs[cell * 2 + 1]
    if (near === other) return near
    const i = near * 3
    const j = other * 3
    const wr = palette[j] - palette[i]
    const wg = palette[j + 1] - palette[i + 1]
    const wb = palette[j + 2] - palette[i + 2]
    const along = WEIGHT[0] * wr * (r - palette[i]) + WEIGHT[1] * wg * (g - palette[i + 1]) + WEIGHT[2] * wb * (b - palette[i + 2])
    const part = along / (WEIGHT[0] * wr * wr + WEIGHT[1] * wg * wg + WEIGHT[2] * wb * wb)
    return part >= SURE && part > order ? other : near
  }
}

// ─── One picture after another ──────────────────────────────────────────────

/** What has to be drawn of a picture over what there already is. */
export type Patch = { x: number; y: number; width: number; height: number; pixels: Uint8Array }

/** A picture as the file tells it. */
export type Told = Patch & {
  palette: Palette
  /** Hundredths of a second it is seen. */
  delay: number
  /** All of it is taken away before the next one. */
  clear: boolean
}

/** What may change of a pixel, adding up its three colours, for it to be left as it is: that is noise, and would only flicker. */
const STEADY = 2
/** Pictures of a stretch that its colours are taken from, and pixels of all of them together. */
const LOOKED = { pictures: 6, pixels: 900_000 }
/** What is seen of a pixel where there is nothing. */
const NOTHING = -1
/** Nothing at all cannot be told: one pixel that is not drawn stands for it. */
const nothing = (): Patch => ({ x: 0, y: 0, width: 1, height: 1, pixels: Uint8Array.of(CLEAR) })

/**
 * Tells pictures one after the other. Of each one, only what is not as it was;
 * and one like the one before is just that one, seen for longer.
 *
 * @param through Whether they may be seen through.
 */
export function createTeller(width: number, height: number, through: boolean) {
  const area = width * height
  /** The colour each pixel is seen with. */
  const shown = new Int32Array(area).fill(NOTHING)
  /** What each of them was when that colour was chosen. */
  const meant = new Uint8ClampedArray(area * 4)
  let palette: Palette = new Uint8Array(3 * (COLORS + 1))
  let pick = createPicker(palette)
  /** The last one, kept until it is known whether something of it has to be taken away. */
  let held: { told: Told; pick: Picker } | null = null

  /** Whether there is something in a pixel. A soft shadow is made of dots, and an edge is where it is. */
  const isThere = (rgba: Uint8ClampedArray, i: number, order: number) => {
    if (!through) return true
    const dark = rgba[i] < 48 && rgba[i + 1] < 48 && rgba[i + 2] < 48
    return rgba[i + 3] > (dark ? 8 + order * 240 : 127)
  }
  const isSteady = (rgba: Uint8ClampedArray, i: number) =>
    shown[i >> 2] !== NOTHING && Math.abs(rgba[i] - meant[i]) + Math.abs(rgba[i + 1] - meant[i + 1]) + Math.abs(rgba[i + 2] - meant[i + 2]) <= STEADY
  const orderOf = (at: number) => ORDER[(((at / width) & 7) << 3) | (at % width & 7)]

  /** Chooses the colours of a stretch by what there is to draw in it. */
  const look = (pictures: Uint8ClampedArray[]) => {
    const every = Math.ceil(pictures.length / LOOKED.pictures)
    const looked = pictures.filter((_, i) => (pictures.length - 1 - i) % every === 0)
    // Never the same columns of every row.
    let step = Math.max(1, Math.ceil((looked.length * area) / LOOKED.pixels))
    while (step > 1 && width % step === 0) step++
    const sample = new Uint8ClampedArray(looked.length * Math.ceil(area / step) * 4)
    let size = 0
    for (const rgba of looked) {
      for (let at = 0; at < area; at += step) {
        const i = at * 4
        if (!isThere(rgba, i, 0.5) || (!through && isSteady(rgba, i))) continue
        for (let c = 0; c < 3; c++) sample[size + c] = rgba[i + c]
        sample[size + 3] = 255
        size += 4
      }
    }
    if (size === 0) return
    palette = choosePalette([sample.subarray(0, size)])
    pick = createPicker(palette)
  }

  /** The least rectangle with everything that is drawn, or null when nothing is. */
  const crop = (drawn: Uint8Array): Patch | null => {
    let [left, top, right, bottom] = [width, height, -1, -1]
    for (let y = 0, at = 0; y < height; y++) {
      for (let x = 0; x < width; x++, at++) {
        if (drawn[at] === CLEAR) continue
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        bottom = y
      }
    }
    if (right < 0) return null
    const [wide, tall] = [right - left + 1, bottom - top + 1]
    const pixels = new Uint8Array(wide * tall)
    for (let row = 0; row < tall; row++) pixels.set(drawn.subarray((top + row) * width + left, (top + row) * width + left + wide), row * wide)
    return { x: left, y: top, width: wide, height: tall, pixels }
  }

  const change = (rgba: Uint8ClampedArray): Patch | null => {
    const drawn = new Uint8Array(area).fill(CLEAR)
    for (let y = 0, at = 0; y < height; y++) {
      for (let x = 0; x < width; x++, at++) {
        const i = at * 4
        const order = ORDER[((y & 7) << 3) | (x & 7)]
        if (isSteady(rgba, i) || !isThere(rgba, i, order)) continue
        const [r, g, b] = [(meant[i] = rgba[i]), (meant[i + 1] = rgba[i + 1]), (meant[i + 2] = rgba[i + 2])]
        const index = pick(r, g, b, order)
        const color = (palette[index * 3] << 16) | (palette[index * 3 + 1] << 8) | palette[index * 3 + 2]
        if (color === shown[at]) continue
        shown[at] = color
        drawn[at] = index
      }
    }
    return crop(drawn)
  }

  const vanishes = (rgba: Uint8ClampedArray) => {
    for (let at = 0; at < area; at++) if (shown[at] !== NOTHING && !isThere(rgba, at * 4, orderOf(at))) return true
    return false
  }

  /** All that is seen, told again from the start: only what a picture draws can be taken away with it. */
  const whole = (choose: Picker): Patch => {
    const drawn = new Uint8Array(area).fill(CLEAR)
    for (let at = 0; at < area; at++) if (shown[at] !== NOTHING) drawn[at] = choose(meant[at * 4], meant[at * 4 + 1], meant[at * 4 + 2], orderOf(at))
    return crop(drawn) ?? nothing()
  }

  return {
    /** @param pictures Those of a stretch, which share their colours. @returns The ones that are done with: the last is kept for the next time. */
    tell(pictures: { pixels: Uint8ClampedArray; delay: number }[]): Told[] {
      look(pictures.map(({ pixels }) => pixels))
      const done: Told[] = []
      for (const { pixels, delay } of pictures) {
        if (through && held && vanishes(pixels)) {
          held.told = { ...held.told, ...whole(held.pick), clear: true }
          shown.fill(NOTHING)
        }
        const patch = change(pixels)
        if (!patch && held && !held.told.clear) {
          held.told.delay += delay
          continue
        }
        if (held) done.push(held.told)
        held = { told: { ...(patch ?? nothing()), palette, delay, clear: false }, pick }
      }
      return done
    },
    /** The last one. */
    finish: (): Told[] => (held ? [held.told] : []),
  }
}

// ─── The file ───────────────────────────────────────────────────────────────

/** Bits of a pixel, and the codes that are not strings of them. */
const DEPTH = 8
const RESTART = 1 << DEPTH
const END = RESTART + 1
const FULL = 4096
/** Slots in which strings are looked for: a power of two, with room to spare. */
const SLOTS = 1 << 14

/** Tells strings of pixels that have already come by where they were. */
export function compress(pixels: Uint8Array): Bytes {
  let out = new Uint8Array(1024 + (pixels.length >> 1)) as Bytes
  // The first byte of each block tells how long it is.
  let [at, block] = [1, 0]
  let [held, bits] = [0, 0]
  const put = (byte: number) => {
    if (at + 2 > out.length) {
      const more = new Uint8Array(out.length * 2)
      more.set(out)
      out = more
    }
    out[at++] = byte
    if (at - block === 256) {
      out[block] = 255
      block = at++
    }
  }
  const keys = new Int32Array(SLOTS)
  const codes = new Uint16Array(SLOTS)
  let [next, size] = [END + 1, DEPTH + 1]
  const write = (code: number) => {
    held |= code << bits
    bits += size
    while (bits >= 8) {
      put(held & 255)
      held >>>= 8
      bits -= 8
    }
  }

  write(RESTART)
  let string = pixels[0]
  for (let i = 1; i < pixels.length; i++) {
    const pixel = pixels[i]
    const key = ((string << 8) | pixel) + 1
    let slot = (Math.imul(key, 0x9e3779b1) >>> 18) & (SLOTS - 1)
    while (keys[slot] !== 0 && keys[slot] !== key) slot = (slot + 1) & (SLOTS - 1)
    if (keys[slot] === key) {
      string = codes[slot]
      continue
    }
    write(string)
    string = pixel
    if (next < FULL) {
      if (next === 1 << size) size++
      keys[slot] = key
      codes[slot] = next++
    } else {
      write(RESTART)
      keys.fill(0)
      ;[next, size] = [END + 1, DEPTH + 1]
    }
  }
  write(string)
  if (next === 1 << size && size < 12) size++
  write(END)
  if (bits > 0) put(held & 255)
  // The last block is closed, and an empty one tells that there are no more.
  if (at - block > 1) {
    out[block] = at - block - 1
    out[at] = 0
    return out.slice(0, at + 1)
  }
  out[block] = 0
  return out.slice(0, block + 1)
}

const low = (value: number) => u8(value & 255, value >> 8)

/** How a file begins: its size, and that it goes round for ever. */
export const gifHead = (width: number, height: number): Bytes => join(ascii('GIF89a'), low(width), low(height), u8(0x70, 0, 0), u8(0x21, 0xff, 11), ascii('NETSCAPE2.0'), u8(3, 1, 0, 0, 0))

/** The longest a picture can be told to be seen for. */
const LONGEST = 0xffff

/** One of its pictures. @param data Its pixels, compressed. */
export const gifFrame = ({ x, y, width, height, palette, delay, clear }: Omit<Told, 'pixels'>, data: Uint8Array): Bytes =>
  join(u8(0x21, 0xf9, 4, ((clear ? 2 : 1) << 2) | 1), low(Math.min(LONGEST, delay)), u8(CLEAR, 0), u8(0x2c), low(x), low(y), low(width), low(height), u8(0x87), palette, u8(DEPTH), data)

export const GIF_END: Bytes = u8(0x3b)
