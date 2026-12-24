// The files of the videos and the sounds: those that have just been chosen, and
// those that are kept in this browser. They never travel inside a document,
// which only tells their id.

import { readFile } from './storage'

const files = new Map<string, Promise<Blob | null>>()
const urls = new Map<string, string>()

/** Has a file at hand for the rest of the visit, even if it cannot be kept. */
export const holdFile = (id: string, file: Blob) => void files.set(id, Promise.resolve(file))

/** A file, or null when it is no longer there. */
export function fileOf(id: string): Promise<Blob | null> {
  let file = files.get(id)
  if (!file) files.set(id, (file = readFile(id).catch(() => null)))
  return file
}

/** Its address, the same one for whoever asks for it. */
export async function fileUrl(id: string): Promise<string | null> {
  const file = await fileOf(id)
  if (file && !urls.has(id)) urls.set(id, URL.createObjectURL(file))
  return urls.get(id) ?? null
}
