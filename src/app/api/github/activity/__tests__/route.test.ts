// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Commit, RepoCreation } from '@/lib/github/types'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))

const mockSettings = vi.hoisted(() => vi.fn())
vi.mock('@/lib/settings', () => ({ getSettings: mockSettings }))

const mockFetchHeroCommits = vi.hoisted(() => vi.fn())

vi.mock('@/lib/github/queries', () => ({ fetchHeroCommits: mockFetchHeroCommits }))

import { GET } from '../route'

const commit = (repo: string, committedAt: string, isPrivate = false): Commit => ({
  oid: `${repo}-${committedAt}`,
  repo,
  isPrivate,
  branch: 'main',
  committedAt,
  message: 'msg',
  url: 'https://example.com',
  additions: 1,
  deletions: 0,
})

beforeEach(() => {
  vi.clearAllMocks()
  mockSettings.mockResolvedValue({ activityRepoIds: ['id-web', 'id-secret'] })
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-09-16T10:00:00Z'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('GET /api/github/activity', () => {
  it('returns one rolling 30-day point per day of the last year, with every repo and its creation', async () => {
    const creations: RepoCreation[] = [
      { repo: 'secret', isPrivate: true, url: 'https://example.com', createdAt: '2026-09-16T09:00:00Z' },
    ]
    mockFetchHeroCommits.mockResolvedValue({
      commits: [commit('web', '2026-09-15T10:00:00Z'), commit('secret', '2026-09-15T11:00:00Z', true)],
      repoCreations: creations,
    })

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(mockFetchHeroCommits).toHaveBeenCalledWith({ start: '2025-08-20', end: '2026-09-16' }, ['id-web', 'id-secret'])
    expect(body.points).toHaveLength(364)
    expect(body.points[0]).toMatchObject({ start: '2025-08-20', end: '2025-09-18' })
    expect(body.points.at(-1)).toMatchObject({
      start: '2026-08-18',
      end: '2026-09-16',
      commits: 2,
      repos: [
        { name: 'secret', commits: 1, isPrivate: true },
        { name: 'web', commits: 1, isPrivate: false },
      ],
      newRepos: ['secret'],
      dayCommits: {},
    })
  })

  it.each([null, { activityRepoIds: [] }])('hides the graph without an explicit selection (%j)', async (settings) => {
    mockSettings.mockResolvedValue(settings)
    const response = await GET()
    await expect(response.json()).resolves.toEqual({ points: [] })
    expect(mockFetchHeroCommits).not.toHaveBeenCalled()
  })

  it('hides the graph when all selected repositories have disappeared', async () => {
    mockFetchHeroCommits.mockResolvedValue({ commits: [], repoCreations: [] })
    await expect((await GET()).json()).resolves.toEqual({ points: [] })
  })

  it('answers 500 with an empty list when GitHub fails', async () => {
    mockFetchHeroCommits.mockRejectedValue(new Error('GitHub responded 502'))

    const response = await GET()

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({ points: [] })
    expect(console.error).toHaveBeenCalled()
  })
})
