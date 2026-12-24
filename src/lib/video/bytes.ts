// The bytes of a file, written and read. Numbers go from their most to their
// least significant byte, as every container here wants them.

export type Bytes = Uint8Array<ArrayBuffer>

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export const ascii = (text: string): Bytes => encoder.encode(text)

/** A number that takes so many bytes. A negative one is told from the largest there is. */
export function uint(value: number, size: number): Bytes {
  const bytes = new Uint8Array(size)
  let rest = value < 0 ? value + 256 ** size : value
  for (let i = size - 1; i >= 0; i--) {
    bytes[i] = rest % 256
    rest = Math.floor(rest / 256)
  }
  return bytes
}
export const u8 = (...values: number[]): Bytes => Uint8Array.from(values)
export const u16 = (value: number): Bytes => uint(value, 2)
export const u32 = (value: number): Bytes => uint(value, 4)

/** Many numbers in a row. */
export function table(values: number[], size: 4 | 8 = 4): Bytes {
  const bytes = new Uint8Array(values.length * size)
  const view = new DataView(bytes.buffer)
  values.forEach((value, i) => (size === 4 ? view.setUint32(i * 4, value) : view.setBigUint64(i * 8, BigInt(value))))
  return bytes
}

export const lengthOf = (parts: { length: number }[]): number => parts.reduce((sum, { length }) => sum + length, 0)

export function join(...parts: Uint8Array[]): Bytes {
  const bytes = new Uint8Array(lengthOf(parts))
  let at = 0
  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }
  return bytes
}

// ─── Reading ────────────────────────────────────────────────────────────────

/** Reads numbers one after the other. */
export function createCursor(bytes: Uint8Array, start = 0) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = start
  const step = (size: number) => (at += size) - size
  return {
    get at() {
      return at
    },
    get left() {
      return bytes.length - at
    },
    go: (to: number) => void (at = to),
    skip: (size: number) => void (at += size),
    u8: () => view.getUint8(step(1)),
    u16: () => view.getUint16(step(2)),
    u32: () => view.getUint32(step(4)),
    i16: () => view.getInt16(step(2)),
    i32: () => view.getInt32(step(4)),
    /** Larger than any file there can be, it loses its last digits. */
    u64: () => Number(view.getBigUint64(step(8))),
    i64: () => Number(view.getBigInt64(step(8))),
    uint(size: number) {
      let value = 0
      for (const byte of bytes.subarray(at, at + size)) value = value * 256 + byte
      at += size
      return value
    },
    bytes: (size: number) => bytes.slice(step(size), at),
    text: (size: number) => decoder.decode(bytes.subarray(step(size), at)),
  }
}
export type Cursor = ReturnType<typeof createCursor>

/** Something long that is read bit by bit. */
export type Source = { size: number; read: (start: number, end: number) => Promise<Uint8Array> }

export const sourceOf = (file: Blob): Source => ({ size: file.size, read: async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer()) })

/** The same source, for whoever asks for little pieces one after the other: it reads more than what it is asked for. */
export function readAhead({ size, read }: Source, room = 1 << 20): Source {
  let held = new Uint8Array(0) as Uint8Array
  let from = 0
  return {
    size,
    async read(start, end) {
      const until = Math.min(size, end)
      if (start < from || until > from + held.length) {
        held = await read(start, Math.min(size, Math.max(until, start + room)))
        from = start
      }
      return held.subarray(start - from, until - from)
    },
  }
}
