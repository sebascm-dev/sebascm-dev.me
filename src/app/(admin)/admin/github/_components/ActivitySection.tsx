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
import { Card, CardTitle, Skeleton } from '@/components/admin/ui'
import { SectionError } from './SectionError'
import { StatRow, StatTile } from './StatTile'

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
    <div className="space-y-6">
      <StatRow>
        <ActivityHero
          total={summary.total}
          previousTotal={summary.previousTotal}
          delta={summary.delta}
          sparkline={summary.sparkline}
          range={range}
        />
        <StatTile
          icon={<IconBook2 size={15} />}
          label="Repos activos"
          value={formatNumber(summary.reposWithCommits)}
          caption={`de ${plural(summary.totalRepos, 'repo', 'repos')}`}
        />
        <StatTile
          icon={<IconGitPullRequest size={15} />}
          label="PR creadas"
          value={formatNumber(summary.pullRequests.opened)}
          caption={pullRequestCaption(summary.pullRequests)}
        />
        <StatTile
          icon={<IconAlertCircle size={15} />}
          label="Issues abiertas"
          value={<Suspense fallback="…"><IssueCount /></Suspense>}
          caption="Estado actual"
        />
      </StatRow>

      <div className="grid grid-cols-1 items-start gap-6 @[61rem]:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
        <ActivityCalendar key={range} days={summary.days} range={range} />
        <RepoBreakdown perRepo={summary.perRepo} range={range} compact />

        <Card aria-labelledby="activity-feed-title" className="order-last @[61rem]:order-none">
          <CardTitle id="activity-feed-title" icon={IconHistory}>
            Actividad reciente
          </CardTitle>
          <div className="px-4 @[38rem]:px-5">
          {summary.feed.length === 0 ? (
            <EmptyActivity range={range} lastCommitDate={lastCommitDate} />
          ) : (
            <ActivityFeed key={range} grouped items={summary.feed} nowIso={nowIso} limitReached={summary.feed.length === FEED_LIMIT} />
          )}
          </div>
        </Card>

        <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
          <Attention />
        </Suspense>
      </div>
      <p className="text-xs text-muted">Commits propios en la rama principal de tus repositorios · PR de tu autoría · Horario de Madrid</p>
    </div>
  )
}
