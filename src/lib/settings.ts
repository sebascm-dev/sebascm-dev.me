import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { db } from '@/lib/db'
import { settings } from '@/lib/schema'

export const SETTINGS_CACHE_TAG = 'settings'

const readCachedSettings = cache(
  unstable_cache(
    async () => {
      const rows = await db.select().from(settings).limit(1)
      return rows[0] ?? null
    },
    ['settings'],
    { revalidate: 300, tags: [SETTINGS_CACHE_TAG] }
  )
)

export async function getSettings() {
  return readCachedSettings()
}
