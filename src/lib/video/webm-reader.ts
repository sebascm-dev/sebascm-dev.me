// Reads where everything is in a WebM, or in an MKV, without keeping what is in it.

import { createCursor, readAhead, type Cursor, type Source } from './bytes'
import { av1Codec, avcCodec, hevcCodec, vp9Codec, type FootageFile, type PictureTrack, type Place } from './footage-file'

const ID = {
  head: 0x1a45dfa3,
  segment: 0x18538067,
  info: 0x1549a966,
  scale: 0x2ad7b1,
  tracks: 0x1654ae6b,
  entry: 0xae,
  number: 0xd7,
  type: 0x83,
  codec: 0x86,
  config: 0x63a2,
  video: 0xe0,
  width: 0xb0,
  height: 0xba,
  through: 0x53c0,
  cluster: 0x1f43b675,
  time: 0xe7,
  simple: 0xa3,
  group: 0xa0,
  block: 0xa1,
  reference: 0xfb,
}
/** Those that have others in them, and are gone into. */
const NESTED = new Set([ID.segment, ID.cluster, ID.group])
const PICTURES = 1
const SOUND = 2
/** The most the name and the size of an element take, and what is read of a block. */
const HEAD = 12
const BLOCK = 8

/** A number that tells by itself how long it is. */
function readSize(cursor: Cursor, marked = false): number {
  const first = cursor.u8()
  const length = Math.clz32(first) - 23
  let value = marked ? first : first & (0xff >> length)
  let unknown = value === 0xff >> length
  for (let i = 1; i < length; i++) {
    const byte = cursor.u8()
    unknown &&= byte === 0xff
    value = value * 256 + byte
  }
  return unknown && !marked ? Infinity : value
}

type Element = { id: number; start: number; end: number }

function* elementsIn(bytes: Uint8Array, start = 0, end = bytes.length): Generator<Element & { value: () => number }> {
  const cursor = createCursor(bytes, start)
  while (cursor.at < end) {
    const id = readSize(cursor, true)
    const size = readSize(cursor)
    const from = cursor.at
    const until = Math.min(end, from + size)
    yield { id, start: from, end: until, value: () => createCursor(bytes, from).uint(until - from) }
    cursor.go(until)
  }
}

type Track = Omit<PictureTrack, 'places'> & { number: number; codecId: string }

function readTrack(bytes: Uint8Array, entry: Element): { type: number; track: Track } {
  const track: Track = { number: 0, codecId: '', codec: '', description: undefined, width: 0, height: 0, turn: 0, through: false }
  let type = 0
  for (const { id, start, end, value } of elementsIn(bytes, entry.start, entry.end)) {
    if (id === ID.number) track.number = value()
    else if (id === ID.type) type = value()
    else if (id === ID.codec) track.codecId = createCursor(bytes, start).text(end - start)
    else if (id === ID.config) track.description = bytes.slice(start, end)
    else if (id === ID.video) {
      for (const inner of elementsIn(bytes, start, end)) {
        if (inner.id === ID.width) track.width = inner.value()
        if (inner.id === ID.height) track.height = inner.value()
        if (inner.id === ID.through) track.through = inner.value() === 1
      }
    }
  }
  return { type, track }
}

/** The profile of a VP9, that only its pictures tell. */
const vp9Profile = (first: Uint8Array) => ((first[0] >> 5) & 1) | ((first[0] >> 3) & 2)

/** How to decode a track, or null when nobody could. */
function decoding({ codecId, description }: Track, first: Uint8Array): Pick<PictureTrack, 'codec' | 'description'> | null {
  if (codecId === 'V_VP8') return { codec: 'vp8', description: undefined }
  if (codecId === 'V_VP9') {
    const profile = vp9Profile(first)
    return { codec: vp9Codec(profile, 51, profile > 1 ? 10 : 8), description: undefined }
  }
  if (!description) return null
  if (codecId === 'V_AV1') return { codec: av1Codec(description), description: undefined }
  if (codecId === 'V_MPEG4/ISO/AVC') return { codec: avcCodec(description), description }
  if (codecId === 'V_MPEGH/ISO/HEVC') return { codec: hevcCodec(description), description }
  return null
}

/** Whether a file is one of these, by how it begins. */
export const isWebm = (head: Uint8Array): boolean => head.length >= 4 && createCursor(head).u32() === ID.head

export async function readWebm(file: Source): Promise<FootageFile> {
  const { size, read } = readAhead(file)
  let scale = 1_000_000
  let time = 0
  let sound = false
  let found: Track | null = null
  /** A block of a group is only known to need others once all of the group has been read. */
  let last: Place | null = null
  const places: Place[] = []

  let at = 0
  while (at < size) {
    const head = await read(at, at + HEAD)
    if (head.length < 2) break
    const cursor = createCursor(head)
    const id = readSize(cursor, true)
    const length = readSize(cursor)
    const start = at + cursor.at
    const end = Math.min(size, start + length)
    at = NESTED.has(id) ? start : end

    if (id === ID.info) {
      const bytes = await read(start, end)
      for (const element of elementsIn(bytes)) if (element.id === ID.scale) scale = element.value()
    } else if (id === ID.tracks) {
      const bytes = await read(start, end)
      const tracks = [...elementsIn(bytes)].filter((element) => element.id === ID.entry).map((entry) => readTrack(bytes, entry))
      found = tracks.find(({ type }) => type === PICTURES)?.track ?? null
      sound = tracks.some(({ type }) => type === SOUND)
    } else if (id === ID.time) {
      time = createCursor(await read(start, end)).uint(end - start)
    } else if (id === ID.reference) {
      if (last) last.key = false
    } else if (id === ID.simple || id === ID.block) {
      const block = createCursor(await read(start, Math.min(end, start + BLOCK)))
      const number = readSize(block)
      const seen = Math.round(((time + block.i16()) * scale) / 1_000)
      const flags = block.u8()
      last = number === found?.number ? { offset: start + block.at, size: end - start - block.at, time: seen, key: id === ID.block || (flags & 0x80) > 0 } : null
      if (last) places.push(last)
    }
  }

  if (!found || places.length === 0) return { pictures: null, sound }
  const [first] = places
  const how = decoding(found, await read(first.offset, first.offset + 4))
  const { width, height, turn, through } = found
  return { pictures: how && { ...how, width, height, turn, through, places }, sound }
}
