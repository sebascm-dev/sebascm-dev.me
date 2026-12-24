// Saved mockups, kept in this browser only (IndexedDB). localStorage is out of
// the question: a couple of screenshots already exceed its quota.

import { reviveDoc, type StudioDoc } from '@/lib/mockup'

const DATABASE = 'mockup-studio'
const STORE = 'docs'

export type SavedDoc = { id: string; updatedAt: number; doc: StudioDoc }

let connection: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      connection = null
      reject(request.error)
    }
  })
  return connection
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode)
    const request = action(transaction.objectStore(STORE))
    // A write counts once the transaction is done, not when it is accepted.
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export const saveDoc = (doc: StudioDoc) => run('readwrite', (store) => store.put({ id: doc.id, updatedAt: Date.now(), doc } satisfies SavedDoc))

export const deleteDoc = (id: string) => run('readwrite', (store) => store.delete(id))

/** Every saved mockup, most recent first. */
export async function listDocs(): Promise<SavedDoc[]> {
  const saved = await run<SavedDoc[]>('readonly', (store) => store.getAll())
  return saved.map((s) => ({ ...s, doc: reviveDoc(s.doc) })).sort((a, b) => b.updatedAt - a.updatedAt)
}
