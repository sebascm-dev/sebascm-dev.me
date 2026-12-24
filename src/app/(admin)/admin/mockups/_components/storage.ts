// Saved mockups and screenshots, kept in this browser only (IndexedDB).
// localStorage is out of the question: a couple of pictures already exceed it.

import { reviveDoc, type SlotMedia, type StudioDoc } from '@/lib/mockup'

const DATABASE = 'mockup-studio'
const VERSION = 2
/** Pictures live apart from their captures, so that listing them stays light. */
const STORES = ['docs', 'captures', 'pictures'] as const
type StoreName = (typeof STORES)[number]

export type SavedDoc = { id: string; updatedAt: number; doc: StudioDoc }

/** A screenshot of the library, without its full size picture. */
export type Capture = { id: string; name: string; addedAt: number } & Pick<SlotMedia, 'thumb' | 'aspect' | 'palette'>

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

/** Keeps a screenshot; one that is already there only becomes the most recent. */
export async function saveCapture(name: string, { id, image, thumb, aspect, palette }: SlotMedia): Promise<Capture> {
  if (!id || !image) throw new Error('nothing to keep')
  const capture: Capture = { id, name, addedAt: Date.now(), thumb, aspect, palette }
  await run(['captures', 'pictures'], 'readwrite', ({ captures, pictures }) => {
    pictures.put({ id, image })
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
export async function readCapture({ id, thumb, aspect, palette }: Capture): Promise<SlotMedia> {
  const picture = await run<{ image: string } | undefined>(['pictures'], 'readonly', ({ pictures }) => pictures.get(id))
  if (!picture) throw new Error('the picture is gone')
  return { id, image: picture.image, thumb, aspect, palette }
}

export async function deleteCaptures(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  await run(['captures', 'pictures'], 'readwrite', ({ captures, pictures }) => ids.map((id) => (pictures.delete(id), captures.delete(id)))[0])
}
