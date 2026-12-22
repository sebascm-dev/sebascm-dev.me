import type { RangeKey } from '@/lib/github/types'
import { DEFAULT_RANGE } from '@/lib/github/range'

export type DashboardView = 'overview' | 'repos' | 'analytics'

export function dashboardHref(range: RangeKey, view: DashboardView = 'overview', repo?: string) {
  const params = new URLSearchParams()
  if (range !== DEFAULT_RANGE) params.set('range', range)
  if (view !== 'overview') params.set('view', view)
  if (view === 'repos' && repo) params.set('repo', repo)
  return '/admin/github' + (params.size ? '?' + params : '')
}
