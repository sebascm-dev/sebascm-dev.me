// Reads where everything is in an MP4 or in a MOV, without reading what is in it.

import { createCursor, type Cursor, type Source } from './bytes'
import { av1Codec, avcCodec, hevcCodec, vp9Codec, type FootageFile, type PictureTrack, type Place } from './footage-file'

type Box = { type: string; start: number; end: number }

/** The boxes there are in a stretch. */
function* boxesIn(cursor: Cursor, start: number, end: number): Generator<Box> {
  let at = start
  while (at + 8 <= end) {
    cursor.go(at)
    let size = cursor.u32()
    const type = cursor.text(4)
    if (size === 1) size = cursor.u64()
    if (size === 0) size = end - at
    if (size < 8) return
    yield { type, start: cursor.at, end: Math.min(end, at + size) }
    at += size
  }
}

/** Follows a path of boxes, the first of each kind. */
function find(cursor: Cursor, within: Pick<Box, 'start' | 'end'>, ...path: string[]): Box | undefined {
  let found: Pick<Box, 'start' | 'end'> | undefined = within
  for (const type of path) {
    if (!found) return undefined
    found = boxesIn(cursor, found.start, found.end).find((box) => box.type === type)
  }
  return found as Box | undefined
}

/** Reads the numbers of a table, that go in rows. */
function rows(cursor: Cursor, box: Box | undefined, columns: number, read: () => number = cursor.u32): number[][] {
  if (!box) return []
  cursor.go(box.start + 4)
  const count = cursor.u32()
  return Array.from({ length: count }, () => Array.from({ length: columns }, () => read()))
}

/** Bytes before the boxes of what tells how pictures are compressed. */
const ENTRY = 78

/** How to decode the pictures of a track, or null when nobody could. */
function decoding(cursor: Cursor, entry: Box): Pick<PictureTrack, 'codec' | 'description' | 'width' | 'height'> | null {
  cursor.go(entry.start + 24)
  const size = { width: cursor.u16(), height: cursor.u16() }
  const boxes = [...boxesIn(cursor, entry.start + ENTRY, entry.end)]
  const config = (type: string) => {
    const box = boxes.find((b) => b.type === type)
    if (!box) return undefined
    cursor.go(box.start)
    return cursor.bytes(box.end - box.start)
  }
  const avc = config('avcC')
  if (avc) return { ...size, codec: avcCodec(avc), description: avc }
  const hevc = config('hvcC')
  if (hevc) return { ...size, codec: hevcCodec(hevc), description: hevc }
  const av1 = config('av1C')
  if (av1) return { ...size, codec: av1Codec(av1), description: undefined }
  const vp = config('vpcC')
  if (vp) return { ...size, codec: entry.type === 'vp08' ? 'vp8' : vp9Codec(vp[4], vp[5], vp[6] >> 4), description: undefined }
  return null
}

/** Ticks of the track that come before what is seen first, less those in which there is nothing to see. */
function lead(cursor: Cursor, track: Box, scale: number, clock: number): number {
  const box = find(cursor, track, 'edts', 'elst')
  if (!box) return 0
  cursor.go(box.start)
  const long = cursor.u8() === 1
  cursor.skip(3)
  const count = cursor.u32()
  let empty = 0
  for (let i = 0; i < count; i++) {
    const [length, from] = long ? [cursor.u64(), cursor.i64()] : [cursor.u32(), cursor.i32()]
    cursor.skip(4)
    if (from >= 0) return from - (empty * scale) / clock
    empty += length
  }
  return 0
}

/** Turns of a track, told by the matrix that takes its corners to the screen. */
function turnOf(cursor: Cursor, track: Box): PictureTrack['turn'] {
  const box = find(cursor, track, 'tkhd')
  if (!box) return 0
  cursor.go(box.start)
  cursor.go(box.start + (cursor.u8() === 1 ? 52 : 40))
  const [a, b] = [cursor.i32(), cursor.i32()]
  if (Math.abs(b) > Math.abs(a)) return b > 0 ? 90 : 270
  return a < 0 ? 180 : 0
}

function placesOf(cursor: Cursor, tables: Box, scale: number, before: number): Place[] {
  const table = (type: string) => find(cursor, tables, type)
  const sizes = table('stsz')
  if (!sizes) return []
  cursor.go(sizes.start + 4)
  const [same, count] = [cursor.u32(), cursor.u32()]
  const sizeList = same > 0 ? null : Array.from({ length: count }, () => cursor.u32())

  const keys = table('stss')
  const isKey = new Set(rows(cursor, keys, 1).flat())
  const chunks = [...rows(cursor, table('stco'), 1), ...rows(cursor, table('co64'), 1, cursor.u64)].flat()
  const groups = rows(cursor, table('stsc'), 3)
  const lengths = rows(cursor, table('stts'), 2)
  // Older ones do not tell that they may be negative, and are all the same.
  const waits = rows(cursor, table('ctts'), 2, cursor.i32)

  const places: Place[] = []
  let [group, run, inRun, wait, inWait, ticks] = [0, 0, 0, 0, 0, 0]
  chunks.forEach((start, chunk) => {
    while (groups[group + 1] && groups[group + 1][0] <= chunk + 1) group++
    let offset = start
    for (let i = 0; i < (groups[group]?.[1] ?? 0) && places.length < count; i++) {
      const size = sizeList ? sizeList[places.length] : same
      const seen = ticks + (waits[wait]?.[1] ?? 0) - before
      places.push({ offset, size, time: Math.round((seen * 1_000_000) / scale), key: !keys || isKey.has(places.length + 1) })
      offset += size
      ticks += lengths[run]?.[1] ?? 0
      if (++inRun === lengths[run]?.[0]) [run, inRun] = [run + 1, 0]
      if (++inWait === waits[wait]?.[0]) [wait, inWait] = [wait + 1, 0]
    }
  })
  return places
}

/** The box that tells all the rest, wherever in the file it is. */
async function tellingBox({ size, read }: Source): Promise<Uint8Array | null> {
  let at = 0
  while (at + 8 <= size) {
    const cursor = createCursor(await read(at, at + 16))
    let length = cursor.u32()
    const type = cursor.text(4)
    if (length === 1) length = cursor.u64()
    if (length === 0) length = size - at
    if (length < 8) return null
    if (type === 'moov') return read(at, at + length)
    at += length
  }
  return null
}

/** Whether a file is one of these, by how it begins. */
export const isMp4 = (head: Uint8Array): boolean => ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(String.fromCharCode(...head.subarray(4, 8)))

export async function readMp4(source: Source): Promise<FootageFile> {
  const bytes = await tellingBox(source)
  if (!bytes) return { pictures: null, sound: false }
  const cursor = createCursor(bytes)
  const whole = { start: 0, end: bytes.length }
  const film = find(cursor, whole, 'moov')!
  const times = (box: Box | undefined) => {
    if (!box) return 1
    cursor.go(box.start)
    cursor.go(box.start + (cursor.u8() === 1 ? 20 : 12))
    return cursor.u32() || 1
  }
  const clock = times(find(cursor, film, 'mvhd'))
  const tracks = [...boxesIn(cursor, film.start, film.end)].filter(({ type }) => type === 'trak')
  const kindOf = (track: Box) => {
    const box = find(cursor, track, 'mdia', 'hdlr')
    if (!box) return ''
    cursor.go(box.start + 8)
    return cursor.text(4)
  }

  const readTrack = (track: Box): PictureTrack | null => {
    const tables = find(cursor, track, 'mdia', 'minf', 'stbl')
    const entries = tables && find(cursor, tables, 'stsd')
    const entry = entries && boxesIn(cursor, entries.start + 8, entries.end).next().value
    const how = entry && decoding(cursor, entry)
    if (!tables || !how) return null
    const scale = times(find(cursor, track, 'mdia', 'mdhd'))
    const places = placesOf(cursor, tables, scale, lead(cursor, track, scale, clock))
    // Written little by little, its tables are empty, and are all over the file.
    return places.length > 0 ? { ...how, turn: turnOf(cursor, track), through: false, places } : null
  }

  const pictures = tracks.filter((track) => kindOf(track) === 'vide').map(readTrack)
  return { pictures: pictures.find((track) => track !== null) ?? null, sound: tracks.some((track) => kindOf(track) === 'soun') }
}
