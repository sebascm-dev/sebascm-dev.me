import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActivityData, RangeWindows, ReposData } from '@/lib/github/types'

const mockGetActivitySnapshotData = vi.hoisted(() =>
  vi.fn<() => Promise<{ data: ActivityData; windows: RangeWindows }>>()
)
const mockGetReposSnapshotData = vi.hoisted(() => vi.fn<() => Promise<ReposData>>())

vi.mock('@/lib/github/snapshot', () => ({
  getActivitySnapshotData: mockGetActivitySnapshotData,
  getReposSnapshotData: mockGetReposSnapshotData,
}))

import { AnalyticsSection, summarizeLineVolume } from '../AnalyticsSection'
import { LanguagesPanel } from '../LanguagesPanel'

const windows: RangeWindows = {
  key: '30d',
  days: 30,
  current: { start: '2026-11-23', end: '2026-12-22' },
  previous: { start: '2026-10-24', end: '2026-11-22' },
  since: '2026-10-23T00:00:00Z',
}

describe('AnalyticsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('computes additions, deletions and net balance strictly inside the window', () => {
    const volume = summarizeLineVolume(
      [
        {
          oid: '1111111',
          repo: 'sebascm-dev.me',
          isPrivate: false,
          branch: 'master',
          committedAt: '2026-12-20T12:00:00Z',
          message: 'feat: inside window',
          url: 'https://github.com/sebascm-dev/sebascm-dev.me/commit/1',
          additions: 120,
          deletions: 30,
        },
        {
          oid: '2222222',
          repo: 'sebascm-dev.me',
          isPrivate: false,
          branch: 'master',
          committedAt: '2026-11-01T12:00:00Z',
          message: 'feat: previous window',
          url: 'https://github.com/sebascm-dev/sebascm-dev.me/commit/2',
          additions: 500,
          deletions: 200,
        },
      ],
      windows.current
    )

    expect(volume).toEqual({ additions: 120, deletions: 30, net: 90 })
  })

  it('renders streak, active days, daily rate, line volume and repository shares', async () => {
    mockGetActivitySnapshotData.mockResolvedValue({
      windows,
      data: {
        totalRepos: 8,
        fetchedAt: '2026-12-22T00:00:00Z',
        pullRequests: [],
        releases: [],
        repoCreations: [],
        commits: [
          {
            oid: 'aaaaaaa',
            repo: 'reels-motion-ai',
            isPrivate: true,
            branch: 'main',
            committedAt: '2026-12-21T10:00:00Z',
            message: 'feat: timeline',
            url: 'https://github.com/sebascm-dev/reels-motion-ai/commit/a',
            additions: 80,
            deletions: 20,
          },
          {
            oid: 'bbbbbbb',
            repo: 'reels-motion-ai',
            isPrivate: true,
            branch: 'main',
            committedAt: '2026-12-22T10:00:00Z',
            message: 'feat: export',
            url: 'https://github.com/sebascm-dev/reels-motion-ai/commit/b',
            additions: 40,
            deletions: 10,
          },
          {
            oid: 'ccccccc',
            repo: 'sebascm-dev.me',
            isPrivate: false,
            branch: 'master',
            committedAt: '2026-12-22T11:00:00Z',
            message: 'fix: panel',
            url: 'https://github.com/sebascm-dev/sebascm-dev.me/commit/c',
            additions: 30,
            deletions: 5,
          },
        ],
      },
    })
    mockGetReposSnapshotData.mockResolvedValue({
      repos: [],
      fetchedAt: '2026-12-22T00:00:00Z',
      languages: [{ name: 'TypeScript', bytes: 900, share: 0.9 }, { name: 'CSS', bytes: 100, share: 0.1 }],
    })

    render(await AnalyticsSection({ range: '30d' }))

    expect(screen.getByText('Racha actual')).toBeInTheDocument()
    expect(screen.getByText('2 días')).toBeInTheDocument()
    expect(screen.getByText('Días activos')).toBeInTheDocument()
    expect(screen.getByText('7% del periodo')).toBeInTheDocument()
    expect(screen.getByText('Media por día activo')).toBeInTheDocument()
    expect(screen.getByText('1,5')).toBeInTheDocument()
    expect(screen.getByText('+150')).toBeInTheDocument()
    expect(screen.getByText('−35')).toBeInTheDocument()
    expect(screen.getByText('Balance +115 líneas')).toBeInTheDocument()
    expect(screen.getByText('Commits por repositorio')).toBeInTheDocument()
    expect(screen.getByText('66,7%')).toBeInTheDocument()
    expect(screen.getByText('33,3%')).toBeInTheDocument()
    expect(screen.getByText('Commits por día de la semana')).toBeInTheDocument()

    render(await LanguagesPanel())
    expect(screen.getByText('TypeScript')).toBeInTheDocument()
    expect(screen.getByText('90,0%')).toBeInTheDocument()
  })
})
