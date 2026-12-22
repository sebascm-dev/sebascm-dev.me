import { RepoDetail } from './RepoDetail'
import { countPerRepo } from '@/lib/github/activity'
import { plural } from '@/lib/github/format'
import { getActivitySnapshotData, getReposSnapshotData } from '@/lib/github/snapshot'
import { settle } from '@/lib/github/settle'
import type { RangeKey } from '@/lib/github/types'
import { RepoTable } from './RepoTable'
import { SectionError } from './SectionError'

export async function ReposSection({ range, repo }: { range: RangeKey; repo?: string }) {
  const [repos, activity] = await Promise.all([settle(getReposSnapshotData()), settle(getActivitySnapshotData(range))])

  if (!repos.ok) {
    console.error('[admin/github] repositories failed to load', repos.error)
    return <SectionError title="Repositorios" error={repos.error} />
  }

  const selected = repos.value.repos.find(entry => entry.name === repo)
  if (selected) {
    return <RepoDetail repo={selected} range={range} activity={activity.ok ? activity.value : null} />
  }

  // The table still renders when activity fails; the range column then shows dashes
  const rangeCounts = activity.ok
    ? Object.fromEntries(
        countPerRepo(activity.value.data.commits, activity.value.windows.current).map((entry) => [entry.repo, entry.count])
      )
    : null

  return (
    <section aria-labelledby="repos-title" className="space-y-3">
      <div>
        <h2 id="repos-title" className="text-base font-semibold text-white">
          Repositorios
        </h2>
        <p className="mt-0.5 text-xs text-gray-400">
          {plural(repos.value.repos.length, 'repositorio', 'repositorios')} · Tus commits del periodo y el total histórico de la rama principal
        </p>
      </div>
      <RepoTable range={range} repos={repos.value.repos} rangeCounts={rangeCounts} nowIso={new Date().toISOString()} />
    </section>
  )
}
