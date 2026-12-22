import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '@/lib/github/operations'

const mockGetProjects = vi.hoisted(() => vi.fn<() => Promise<Project[]>>())
const mockGetReviews = vi.hoisted(() => vi.fn())
const mockGetChecks = vi.hoisted(() => vi.fn())

vi.mock('@/lib/github/operations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/github/operations')>()
  return {
    ...actual,
    getProjects: mockGetProjects,
    getReviews: mockGetReviews,
    getChecks: mockGetChecks,
  }
})

import { Attention, Checks, IssueCount } from '../Attention'

const sampleProject: Project = {
  name: 'electricsound',
  url: 'https://github.com/sebascm-dev/electricsound',
  defaultBranchRef: { name: 'main' },
  issues: {
    totalCount: 1,
    nodes: [{ title: 'Revisar reproductor en móvil', number: 12, url: 'https://github.com/sebascm-dev/electricsound/issues/12' }],
  },
  pullRequests: {
    totalCount: 1,
    nodes: [{ title: 'feat: optimizar audio', number: 5, url: 'https://github.com/sebascm-dev/electricsound/pull/5', isDraft: true }],
  },
}

describe('Attention & IssueCount', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sums open issues across projects and falls back to a dash on failure', async () => {
    mockGetProjects.mockResolvedValueOnce([sampleProject, { ...sampleProject, name: 'other', issues: { totalCount: 3, nodes: [] } }])
    expect(await IssueCount()).toBe(4)

    mockGetProjects.mockRejectedValueOnce(new Error('network'))
    expect(await IssueCount()).toBe('—')
  })

  it('renders requested reviews, open PRs and open issues independent of period', async () => {
    mockGetProjects.mockResolvedValue([sampleProject])
    mockGetReviews.mockResolvedValue({
      issueCount: 1,
      nodes: [{ title: 'chore: actualizar dependencias', number: 9, url: 'https://github.com/org/repo/pull/9', repository: { nameWithOwner: 'org/repo' } }],
    })
    mockGetChecks.mockResolvedValue([])

    render(await Attention())

    expect(screen.getByText('Revisiones solicitadas · 1')).toBeInTheDocument()
    expect(screen.getByText('chore: actualizar dependencias')).toBeInTheDocument()
    expect(screen.getByText('PR · electricsound (1)')).toBeInTheDocument()
    expect(screen.getByText('#5 · Borrador')).toBeInTheDocument()
    expect(screen.getByText('Issues · electricsound (1)')).toBeInTheDocument()
    expect(screen.getByText('Revisar reproductor en móvil')).toBeInTheDocument()
  })

  it('renders failed workflow runs and unavailable Actions warnings explicitly', async () => {
    mockGetChecks.mockResolvedValueOnce([
      {
        name: 'electricsound',
        runs: {
          ok: true,
          value: [{ workflow_id: 1, name: 'CI', html_url: 'https://github.com/sebascm-dev/electricsound/actions/runs/1', status: 'completed', conclusion: 'failure', created_at: '2026-12-21T20:00:00Z' }],
        },
      },
      {
        name: 'private-repo',
        runs: { ok: false, error: new Error('403') },
      },
    ])

    render(await Checks({ projects: [sampleProject] }))

    expect(screen.getByText('CI')).toBeInTheDocument()
    expect(screen.getByText('electricsound · Ejecución fallida')).toBeInTheDocument()
    expect(screen.getByText('Actions no disponible en private-repo')).toBeInTheDocument()
  })

  it('shows a clean status when there are no pending reviews, PRs or issues', async () => {
    mockGetProjects.mockResolvedValue([
      { ...sampleProject, issues: { totalCount: 0, nodes: [] }, pullRequests: { totalCount: 0, nodes: [] } },
    ])
    mockGetReviews.mockResolvedValue({ issueCount: 0, nodes: [] })
    mockGetChecks.mockResolvedValue([])

    render(await Attention())

    expect(screen.getByText('Sin revisiones, PR ni issues pendientes')).toBeInTheDocument()
  })
})
