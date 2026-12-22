import { IconAlertCircle, IconGitPullRequest, IconBook2, IconHistory } from '@tabler/icons-react'
import { Suspense } from 'react'
import { FEED_LIMIT, summarizeActivity } from '@/lib/github/activity'
import { formatNumber, plural } from '@/lib/github/format'
import { getActivitySnapshotData } from '@/lib/github/snapshot'
import { madridDate } from '@/lib/github/range'
import { settle } from '@/lib/github/settle'
import type { PullRequestCounts, RangeKey } from '@/lib/github/types'
import { ActivityCalendar } from './ActivityCalendar'
import { ActivityFeed } from './ActivityFeed'
import { ActivityHero } from './ActivityHero'
import { EmptyActivity } from './EmptyActivity'
import { Attention, IssueCount } from './Attention'
import { RepoBreakdown } from './RepoBreakdown'
import { SectionError } from './SectionError'
import { StatTile } from './StatTile'

/** "2 fusionadas · 1 abierta"; the open part only appears when there is one */
function pullRequestCaption({ merged, open }: PullRequestCounts) {
  const mergedText = `${formatNumber(merged)} ${merged === 1 ? 'fusionada' : 'fusionadas'}`
  return open > 0 ? `${mergedText} · ${formatNumber(open)} ${open === 1 ? 'abierta' : 'abiertas'}` : mergedText
}

/** Hero, calendar, feed and detail: everything derived from one commit list */
export async function ActivitySection({ range }: { range: RangeKey }) {
  const result = await settle(getActivitySnapshotData(range))

  if (!result.ok) {
    console.error('[admin/github] activity failed to load', result.error)
    return <SectionError title="Actividad" error={result.error} />
  }

  const { data, windows } = result.value
  const summary = summarizeActivity(data, windows)
  const nowIso = new Date().toISOString()
  const lastCommitDate = summary.lastPreviousCommitAt ? madridDate(new Date(summary.lastPreviousCommitAt)) : null

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-[#262629] @[46rem]:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))]">
        <ActivityHero
          total={summary.total}
          previousTotal={summary.previousTotal}
          delta={summary.delta}
          sparkline={summary.sparkline}
          range={range}
        />
        <StatTile
          icon={<IconBook2 size={15} className="text-blue-300" />}
          label="Repos activos"
          value={formatNumber(summary.reposWithCommits)}
          caption={`de ${plural(summary.totalRepos, 'repo', 'repos')}`}
        />
        <StatTile
          icon={<IconGitPullRequest size={15} className="text-violet-300" />}
          label="PR creadas"
          value={formatNumber(summary.pullRequests.opened)}
          caption={pullRequestCaption(summary.pullRequests)}
        />
        <StatTile
          icon={<IconAlertCircle size={15} className="text-amber-300" />}
          label="Issues abiertas"
          value={<Suspense fallback="…"><IssueCount /></Suspense>}
          caption="Estado actual"
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 @[61rem]:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
        <ActivityCalendar key={range} days={summary.days} range={range} />
        <RepoBreakdown perRepo={summary.perRepo} range={range} compact />

        <section
          aria-labelledby="activity-feed-title"
          className="order-last min-w-0 rounded-xl @[61rem]:order-none border border-white/10 bg-[#111113] px-4 @[38rem]:px-5"
        >
          <h2 id="activity-feed-title" className="flex items-center gap-2 border-b border-white/10 py-4 text-sm font-semibold">
            <IconHistory size={17} className="text-gray-400" aria-hidden="true" />
            Actividad reciente
          </h2>
          {summary.feed.length === 0 ? (
            <EmptyActivity range={range} lastCommitDate={lastCommitDate} />
          ) : (
            <ActivityFeed key={range} grouped items={summary.feed} nowIso={nowIso} limitReached={summary.feed.length === FEED_LIMIT} />
          )}
        </section>

        <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-white/5" />}>
          <Attention />
        </Suspense>
      </div>
      <p className="text-xs text-gray-400">Commits propios en la rama principal de tus repositorios · PR de tu autoría · Horario de Madrid</p>
    </div>
  )
}
