// Saved mockups, screenshots and videos, kept in this browser only (IndexedDB).
// localStorage is out of the question: a couple of pictures already exceed it.

import { createFootage, reviveDoc, type Footage, type SlotMedia, type StudioDoc } from '@/lib/mockup'

const DATABASE = 'mockup-studio'
const VERSION = 3
/** Pictures and videos live apart from their captures, so that listing them stays light. */
const STORES = ['docs', 'captures', 'pictures', 'videos'] as const
type StoreName = (typeof STORES)[number]

export type SavedDoc = { id: string; updatedAt: number; doc: StudioDoc }

/** A screenshot or a video of the library, without its full size picture and its file. */
export type Capture = { id: string; name: string; addedAt: number; video?: Pick<Footage, 'duration' | 'width' | 'height'> } & Pick<SlotMedia, 'thumb' | 'aspect' | 'palette'>

let connection: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, VERSION)
    const fail = (reason: unknown) => {
      connection = null
      reject(reason)
    }
    request.onupgradeneeded = () => {
      const db = request.result
      for (const name of STORES) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' })
    }
    request.onsuccess = () => {
      const db = request.result
      // Lets another tab with a newer version of the studio go on.
      db.onversionchange = () => {
        db.close()
        connection = null
      }
      resolve(db)
    }
    request.onerror = () => fail(request.error)
    request.onblocked = () => fail(new Error('another tab keeps the database open'))
  })
  return connection
}

type Stores = Record<StoreName, IDBObjectStore>

async function run<T>(names: StoreName[], mode: IDBTransactionMode, action: (stores: Stores) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(names, mode)
    const request = action(Object.fromEntries(names.map((name) => [name, transaction.objectStore(name)])) as Stores)
    // A write counts once the transaction is done, not when it is accepted.
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

// ─── Mockups ────────────────────────────────────────────────────────────────

export const saveDoc = (doc: StudioDoc) => run(['docs'], 'readwrite', ({ docs }) => docs.put({ id: doc.id, updatedAt: Date.now(), doc } satisfies SavedDoc))

export const deleteDoc = (id: string) => run(['docs'], 'readwrite', ({ docs }) => docs.delete(id))

/** Every saved mockup, most recent first. */
export async function listDocs(): Promise<SavedDoc[]> {
  const saved = await run<SavedDoc[]>(['docs'], 'readonly', ({ docs }) => docs.getAll())
  return saved.map((s) => ({ ...s, doc: reviveDoc(s.doc) })).sort((a, b) => b.updatedAt - a.updatedAt)
}

// ─── Library ────────────────────────────────────────────────────────────────

/**
 * Keeps a screenshot; one that is already there only becomes the most recent.
 *
 * @param file What moves in it, when it is a video.
 */
export async function saveCapture(name: string, { id, image, thumb, aspect, palette, video }: SlotMedia, file?: Blob): Promise<Capture> {
  if (!id || !image) throw new Error('nothing to keep')
  const capture: Capture = { id, name, addedAt: Date.now(), thumb, aspect, palette, ...(video && { video: { duration: video.duration, width: video.width, height: video.height } }) }
  await run(['captures', 'pictures', 'videos'], 'readwrite', ({ captures, pictures, videos }) => {
    pictures.put({ id, image })
    if (file) videos.put({ id, file })
    return captures.put(capture)
  })
  return capture
}

/** Every screenshot of the library, most recent first. */
export async function listCaptures(): Promise<Capture[]> {
  const all = await run<Capture[]>(['captures'], 'readonly', ({ captures }) => captures.getAll())
  return all.sort((a, b) => b.addedAt - a.addedAt)
}

/** A screenshot at full size, ready for a device. */
export async function readCapture({ id, thumb, aspect, palette, video }: Capture): Promise<SlotMedia> {
  const picture = await run<{ image: string } | undefined>(['pictures'], 'readonly', ({ pictures }) => pictures.get(id))
  if (!picture) throw new Error('the picture is gone')
  return { id, image: picture.image, thumb, aspect, palette, ...(video && { video: createFootage(id, video) }) }
}

/** The files of the videos stay until the next visit: some mockup may be using them, or go back to them. */
export async function deleteCaptures(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await run(['captures', 'pictures'], 'readwrite', ({ captures, pictures }) => ids.map((id) => (pictures.delete(id), captures.delete(id)))[0])
}

export async function readVideoFile(id: string): Promise<Blob | null> {
  const found = await run<{ file: Blob } | undefined>(['videos'], 'readonly', ({ videos }) => videos.get(id))
  return found?.file ?? null
}

export const listVideoFiles = () => run<IDBValidKey[]>(['videos'], 'readonly', ({ videos }) => videos.getAllKeys())

/** Lets go of the videos that are neither in the library nor in any mockup. */
export async function sweepVideos(files: IDBValidKey[], docs: SavedDoc[], captures: Capture[]): Promise<void> {
  const used = new Set<unknown>([...captures.map(({ id }) => id), ...docs.flatMap(({ doc }) => doc.slides.flatMap(({ media }) => media.map(({ video }) => video?.file)))])
  const loose = files.filter((id) => !used.has(id))
  if (loose.length > 0) await run(['videos'], 'readwrite', ({ videos }) => loose.map((id) => videos.delete(id))[0])
}
