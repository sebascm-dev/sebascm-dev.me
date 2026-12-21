// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActivityData, ReposData } from '../types'

const mocks = vi.hoisted(() => ({
  selectRows: vi.fn(),
  upsertRow: vi.fn(),
  after: vi.fn(),
  fetchActivityData: vi.fn(),
  fetchActivityDataIncremental: vi.fn(),
  fetchReposData: vi.fn(),
}))

vi.mock('react', () => ({ cache: <T>(fn: T) => fn }))
vi.mock('next/cache', () => ({ unstable_cache: <T>(fn: T) => fn }))
vi.mock('next/server', () => ({ after: mocks.after }))

vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: mocks.selectRows,
      }),
    }),
    insert: () => ({
      values: (value: unknown) => ({
        onConflictDoUpdate: () => mocks.upsertRow(value),
      }),
    }),
  },
}))

vi.mock('../queries', () => ({
  fetchActivityData: mocks.fetchActivityData,
  fetchActivityDataIncremental: mocks.fetchActivityDataIncremental,
  fetchReposData: mocks.fetchReposData,
}))

import {
  ACTIVITY_SNAPSHOT_KEY,
  REPOS_SNAPSHOT_KEY,
  getActivitySnapshotData,
  getReposSnapshotData,
  refreshGithubSnapshots,
} from '../snapshot'

const sampleActivity: ActivityData = {
  commits: [],
  pullRequests: [],
  releases: [],
  repoCreations: [],
  totalRepos: 8,
  fetchedAt: '2026-09-15T10:00:00.000Z',
}

const sampleRepos: ReposData = {
  repos: [],
  languages: [],
  fetchedAt: '2026-09-15T10:00:00.000Z',
}

describe('github persistent snapshots', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-15T10:02:00.000Z'))
    mocks.upsertRow.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('serves fresh snapshots straight from Postgres without calling GitHub or scheduling after()', async () => {
    mocks.selectRows.mockResolvedValue([
      { key: ACTIVITY_SNAPSHOT_KEY, payload: sampleActivity, fetchedAt: new Date('2026-09-15T10:00:00.000Z') },
      { key: REPOS_SNAPSHOT_KEY, payload: sampleRepos, fetchedAt: new Date('2026-09-15T10:00:00.000Z') },
    ])

    const activity = await getActivitySnapshotData('7d')
    const repos = await getReposSnapshotData()

    expect(activity.data).toEqual(sampleActivity)
    expect(activity.windows.key).toBe('7d')
    expect(repos).toEqual(sampleRepos)
    expect(mocks.fetchActivityData).not.toHaveBeenCalled()
    expect(mocks.fetchActivityDataIncremental).not.toHaveBeenCalled()
    expect(mocks.fetchReposData).not.toHaveBeenCalled()
    expect(mocks.after).not.toHaveBeenCalled()
  })

  it('returns stale snapshots immediately and schedules a non-blocking incremental sync via after()', async () => {
    const staleDate = new Date('2026-09-15T09:40:00.000Z') // 22 min ago (> 5 min stale threshold)
    mocks.selectRows.mockResolvedValue([
      { key: ACTIVITY_SNAPSHOT_KEY, payload: { ...sampleActivity, fetchedAt: staleDate.toISOString() }, fetchedAt: staleDate },
      { key: REPOS_SNAPSHOT_KEY, payload: { ...sampleRepos, fetchedAt: staleDate.toISOString() }, fetchedAt: staleDate },
    ])
    const updatedActivity = { ...sampleActivity, fetchedAt: '2026-09-15T10:02:00.000Z' }
    const updatedRepos = { ...sampleRepos, fetchedAt: '2026-09-15T10:02:00.000Z' }
    mocks.fetchActivityDataIncremental.mockResolvedValue(updatedActivity)
    mocks.fetchReposData.mockResolvedValue(updatedRepos)

    const result = await getActivitySnapshotData('12m')

    // Returned immediately with existing snapshot before background job runs
    expect(result.data.fetchedAt).toBe(staleDate.toISOString())
    expect(mocks.after).toHaveBeenCalledTimes(1)
    expect(mocks.fetchActivityDataIncremental).not.toHaveBeenCalled()

    // Execute the scheduled after() callback and verify incremental sync + DB upsert
    const scheduledCallback = mocks.after.mock.calls[0][0] as () => Promise<void>
    await scheduledCallback()

    expect(mocks.fetchActivityDataIncremental).toHaveBeenCalledTimes(1)
    expect(mocks.fetchReposData).toHaveBeenCalledWith(0)
    expect(mocks.upsertRow).toHaveBeenCalledTimes(2)
  })

  it('falls back to a full GitHub fetch and seeds Postgres when github_cache is empty', async () => {
    mocks.selectRows.mockResolvedValue([])
    mocks.fetchActivityData.mockResolvedValue(sampleActivity)

    const result = await getActivitySnapshotData('30d')

    expect(result.data).toEqual(sampleActivity)
    expect(mocks.fetchActivityData).toHaveBeenCalledTimes(1)
    expect(mocks.upsertRow).toHaveBeenCalledWith(expect.objectContaining({ key: ACTIVITY_SNAPSHOT_KEY }))
  })

  it('refreshGithubSnapshots performs incremental sync when an existing snapshot is stored', async () => {
    mocks.selectRows.mockResolvedValue([
      { key: ACTIVITY_SNAPSHOT_KEY, payload: sampleActivity, fetchedAt: new Date('2026-09-15T10:00:00.000Z') },
    ])
    mocks.fetchActivityDataIncremental.mockResolvedValue(sampleActivity)
    mocks.fetchReposData.mockResolvedValue(sampleRepos)

    await refreshGithubSnapshots()

    expect(mocks.fetchActivityDataIncremental).toHaveBeenCalledTimes(1)
    expect(mocks.fetchActivityData).not.toHaveBeenCalled()
    expect(mocks.fetchReposData).toHaveBeenCalledWith(0)
    expect(mocks.upsertRow).toHaveBeenCalledTimes(2)
  })
})
