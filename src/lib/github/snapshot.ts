// Server-only. Persistent Supabase snapshot cache + incremental background sync for /admin/github.
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { after } from 'next/server'
import { inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { githubCache } from '@/lib/schema'
import { GITHUB_CACHE_TAG } from './client'
import { fetchActivityData, fetchActivityDataIncremental, fetchReposData } from './queries'
import { getRangeWindows } from './range'
import type { ActivityData, RangeKey, ReposData } from './types'

export const ACTIVITY_SNAPSHOT_KEY = 'activity-12m'
export const REPOS_SNAPSHOT_KEY = 'repos'

/** Antigüedad tras la cual devolvemos el snapshot al instante y sincronizamos en segundo plano */
export const SNAPSHOT_STALE_MS = 5 * 60 * 1000

interface SnapshotEntry<T> {
  payload: T
  fetchedAtMs: number
}

interface SnapshotBundle {
  activity: SnapshotEntry<ActivityData> | null
  repos: SnapshotEntry<ReposData> | null
}

let inFlightBackgroundSync: Promise<void> | null = null

async function readSnapshotsRaw(): Promise<SnapshotBundle> {
  try {
    const rows = await db
      .select({
        key: githubCache.key,
        payload: githubCache.payload,
        fetchedAt: githubCache.fetchedAt,
      })
      .from(githubCache)
      .where(inArray(githubCache.key, [ACTIVITY_SNAPSHOT_KEY, REPOS_SNAPSHOT_KEY]))

    let activity: SnapshotEntry<ActivityData> | null = null
    let repos: SnapshotEntry<ReposData> | null = null

    for (const row of rows) {
      const fetchedAtMs = row.fetchedAt instanceof Date ? row.fetchedAt.getTime() : Date.parse(String(row.fetchedAt))
      if (row.key === ACTIVITY_SNAPSHOT_KEY && row.payload && typeof row.payload === 'object') {
        activity = { payload: row.payload as ActivityData, fetchedAtMs }
      } else if (row.key === REPOS_SNAPSHOT_KEY && row.payload && typeof row.payload === 'object') {
        repos = { payload: row.payload as ReposData, fetchedAtMs }
      }
    }

    return { activity, repos }
  } catch (error) {
    console.error('[github/snapshot] failed to read github_cache from Postgres', error)
    return { activity: null, repos: null }
  }
}

async function writeSnapshot(key: string, payload: ActivityData | ReposData): Promise<void> {
  try {
    const fetchedAt = new Date(Date.parse(payload.fetchedAt) || Date.now())
    await db
      .insert(githubCache)
      .values({ key, payload, fetchedAt, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: githubCache.key,
        set: { payload, fetchedAt, updatedAt: new Date() },
      })
  } catch (error) {
    console.error(`[github/snapshot] failed to persist ${key} snapshot`, error)
  }
}

// Una sola consulta Postgres para toda la página /admin/github, cacheada 60 s en el Data Cache
// e invalidada inmediatamente al pulsar "Actualizar" (updateTag('github')).
const readCachedSnapshots = cache(
  unstable_cache(readSnapshotsRaw, ['github-db-snapshots'], {
    revalidate: 60,
    tags: [GITHUB_CACHE_TAG],
  })
)

function isStale(entry: SnapshotEntry<unknown> | null): boolean {
  if (!entry || !Number.isFinite(entry.fetchedAtMs)) return true
  return Date.now() - entry.fetchedAtMs >= SNAPSHOT_STALE_MS
}

function scheduleBackgroundRefresh(existingActivity: ActivityData | null, refreshActivity: boolean, refreshRepos: boolean) {
  if (!refreshActivity && !refreshRepos) return
  if (inFlightBackgroundSync) return

  const run = async () => {
    try {
      const tasks: Promise<unknown>[] = []
      if (refreshActivity) {
        const windows12m = getRangeWindows('12m')
        tasks.push(
          (existingActivity
            ? fetchActivityDataIncremental(existingActivity, windows12m, 0)
            : fetchActivityData(windows12m, 0)
          ).then((data) => writeSnapshot(ACTIVITY_SNAPSHOT_KEY, data))
        )
      }
      if (refreshRepos) {
        tasks.push(fetchReposData(0).then((data) => writeSnapshot(REPOS_SNAPSHOT_KEY, data)))
      }
      await Promise.allSettled(tasks)
    } catch (error) {
      console.error('[github/snapshot] background sync failed', error)
    } finally {
      inFlightBackgroundSync = null
    }
  }

  try {
    after(() => {
      if (!inFlightBackgroundSync) {
        inFlightBackgroundSync = run()
      }
      return inFlightBackgroundSync
    })
  } catch {
    // Fuera de un ciclo de petición Next.js (tests o scripts): no bloquea ni falla.
  }
}

/**
 * Devuelve la actividad para cualquier rango (`7d`, `30d`, `90d`, `12m`) desde el único
 * snapshot `12m` guardado en Supabase Postgres (~15 ms), recortando por ventana en memoria.
 */
export const getActivitySnapshotData = cache(async (range: RangeKey) => {
  const windows = getRangeWindows(range)
  const bundle = await readCachedSnapshots()

  if (bundle.activity) {
    const staleActivity = isStale(bundle.activity)
    const staleRepos = isStale(bundle.repos)
    if (staleActivity || staleRepos) {
      scheduleBackgroundRefresh(bundle.activity.payload, staleActivity, staleRepos)
    }
    return { data: bundle.activity.payload, windows }
  }

  // Arranque completamente vacío: consulta completa a GitHub y persiste para todas las visitas futuras
  const windows12m = getRangeWindows('12m')
  const fresh = await fetchActivityData(windows12m)
  await writeSnapshot(ACTIVITY_SNAPSHOT_KEY, fresh)
  return { data: fresh, windows }
})

/** Devuelve el resumen de repositorios y lenguajes desde el mismo snapshot de Postgres (~15 ms) */
export const getReposSnapshotData = cache(async (): Promise<ReposData> => {
  const bundle = await readCachedSnapshots()

  if (bundle.repos) {
    const staleActivity = isStale(bundle.activity)
    const staleRepos = isStale(bundle.repos)
    if (staleActivity || staleRepos) {
      scheduleBackgroundRefresh(bundle.activity?.payload ?? null, staleActivity, staleRepos)
    }
    return bundle.repos.payload
  }

  const fresh = await fetchReposData()
  await writeSnapshot(REPOS_SNAPSHOT_KEY, fresh)
  return fresh
})

/**
 * Sincronización incremental bajo demanda (botón "Actualizar" y cron diario):
 * solo consulta los repos tocados desde el último snapshot (~1-2 s en lugar de ~33 s).
 */
export async function refreshGithubSnapshots(): Promise<void> {
  const existing = await readSnapshotsRaw()
  const windows12m = getRangeWindows('12m')

  const [activity, repos] = await Promise.all([
    existing.activity
      ? fetchActivityDataIncremental(existing.activity.payload, windows12m, 0)
      : fetchActivityData(windows12m, 0),
    fetchReposData(0),
  ])

  await Promise.all([
    writeSnapshot(ACTIVITY_SNAPSHOT_KEY, activity),
    writeSnapshot(REPOS_SNAPSHOT_KEY, repos),
  ])
}
