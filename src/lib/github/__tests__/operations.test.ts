import { afterEach, describe, expect, it, vi } from 'vitest'
import { getChecks, latestRuns, runState } from '../operations'

const run = {
  workflow_id: 1, name: 'CI', html_url: 'https://github.com', status: 'completed',
  conclusion: 'failure', created_at: '2026-03-01T10:00:00Z',
}

describe('Actions', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('clears a resolved failure without hiding other broken workflows', () => {
    const fixed = { ...run, conclusion: 'success', created_at: '2026-03-02T10:00:00Z' }
    const runs = latestRuns([fixed, run, { ...run, workflow_id: 2 }])
    expect(runs.map(runState)).toEqual(['Correcta', 'Fallida'])
    expect(runState({ ...run, status: 'queued', conclusion: null })).toBe('En curso')
  })

  it('isolates missing permissions and scopes runs to the default branch', async () => {
    vi.stubEnv('GITHUB_TOKEN', 'test')
    const request = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ workflow_runs: [run] }))
    vi.stubGlobal('fetch', request)
    const empty = { nodes: [], totalCount: 0 }
    const checks = await getChecks(['a', 'b'].map(name => ({
      name, url: '', defaultBranchRef: { name: 'release/v1' }, issues: empty, pullRequests: empty,
    })))
    expect(request.mock.calls[0][0]).toContain('branch=release%2Fv1')
    expect(checks[0].runs.ok).toBe(false)
    expect(checks[1].runs).toEqual({ ok: true, value: [run] })
  })
})
