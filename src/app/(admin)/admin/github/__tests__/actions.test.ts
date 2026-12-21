import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockRequireAdmin = vi.hoisted(() => vi.fn())
const mockUpdateTag = vi.hoisted(() => vi.fn())
const mockRefreshSnapshots = vi.hoisted(() => vi.fn())

vi.mock('@/lib/auth', () => ({ requireAdmin: mockRequireAdmin }))
vi.mock('next/cache', () => ({ updateTag: mockUpdateTag }))
vi.mock('@/lib/github/snapshot', () => ({ refreshGithubSnapshots: mockRefreshSnapshots }))

import { refreshGithub } from '../actions'

describe('refreshGithub', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRefreshSnapshots.mockResolvedValue(undefined)
  })

  it('refreshes the persistent GitHub snapshots and expires the cache tag for the admin', async () => {
    mockRequireAdmin.mockResolvedValue({ id: 'u1', email: 'admin@test.com' })

    await refreshGithub()

    expect(mockRefreshSnapshots).toHaveBeenCalledTimes(1)
    expect(mockUpdateTag).toHaveBeenCalledWith('github')
  })

  it('does not touch snapshots or cache when the user is not the admin', async () => {
    // requireAdmin() redirects by throwing
    mockRequireAdmin.mockRejectedValue(new Error('NEXT_REDIRECT:/login'))

    await expect(refreshGithub()).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRefreshSnapshots).not.toHaveBeenCalled()
    expect(mockUpdateTag).not.toHaveBeenCalled()
  })
})
