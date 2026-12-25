// Saved mockups, screenshots, videos and sounds, kept in this browser only
// (IndexedDB). localStorage is out of the question: a couple of pictures
// already exceed it.

import { createFootage, reviveDoc, type Recording, type SlotMedia, type Sound, type StudioDoc } from '@/lib/mockup'

const DATABASE = 'mockup-studio'
const VERSION = 4
/** Pictures and files live apart from what is told about them, so that listing them stays light. */
const STORES = ['docs', 'captures', 'pictures', 'sounds', 'files'] as const
type StoreName = (typeof STORES)[number]

export type SavedDoc = { id: string; updatedAt: number; doc: StudioDoc }

/** A screenshot or a video of the library, without its full size picture and its file. */
export type Capture = { id: string; name: string; addedAt: number; video?: Recording } & Pick<SlotMedia, 'thumb' | 'aspect' | 'palette'>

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
    // Nothing else is coming: it does not depend on the page being there to answer.
    if (mode === 'readwrite') transaction.commit()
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
  const capture: Capture = { id, name, addedAt: Date.now(), thumb, aspect, palette, ...(video && { video: { duration: video.duration, width: video.width, height: video.height, sound: video.sound } }) }
  await run(['captures', 'pictures', 'files'], 'readwrite', ({ captures, pictures, files }) => {
    pictures.put({ id, image })
    if (file) files.put({ id, file })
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

// ─── Sounds ─────────────────────────────────────────────────────────────────

type SavedSound = Sound & { addedAt: number }

/** Keeps a sound of one's own; one that is already there only becomes the most recent. */
export const saveSound = (sound: Sound, file: Blob) =>
  run(['sounds', 'files'], 'readwrite', ({ sounds, files }) => {
    files.put({ id: sound.id, file })
    return sounds.put({ ...sound, addedAt: Date.now() } satisfies SavedSound)
  })

/** Every sound of one's own, most recent first. */
export async function listSounds(): Promise<Sound[]> {
  const all = await run<SavedSound[]>(['sounds'], 'readonly', ({ sounds }) => sounds.getAll())
  return all.sort((a, b) => b.addedAt - a.addedAt).map(({ id, own, label, duration }) => ({ id, own, label, duration }))
}

/** Like that of a video, its file stays until the next visit. */
export const deleteSound = (id: string) => run(['sounds'], 'readwrite', ({ sounds }) => sounds.delete(id))

// ─── Files ──────────────────────────────────────────────────────────────────

export async function readFile(id: string): Promise<Blob | null> {
  const found = await run<{ file: Blob } | undefined>(['files'], 'readonly', ({ files }) => files.get(id))
  return found?.file ?? null
}

export const listFiles = () => run<IDBValidKey[]>(['files'], 'readonly', ({ files }) => files.getAllKeys())

/** Lets go of the files of videos and sounds that are neither in a library nor in any mockup. */
export async function sweepFiles(files: IDBValidKey[], docs: SavedDoc[], library: { id: string }[]): Promise<void> {
  const inDocs = docs.flatMap(({ doc }) => [...doc.slides.flatMap(({ media }) => media.map(({ video }) => video?.file)), ...doc.sounds.map(({ sound }) => sound.id)])
  const used = new Set<unknown>([...library.map(({ id }) => id), ...inDocs])
  const loose = files.filter((id) => !used.has(id))
  if (loose.length > 0) await run(['files'], 'readwrite', (stores) => loose.map((id) => stores.files.delete(id))[0])
}
