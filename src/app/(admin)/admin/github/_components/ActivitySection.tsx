import { IconCalendarCheck, IconFlame, IconGitPullRequest, IconBook2, IconHistory } from '@tabler/icons-react'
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
import { LanguagesPanel } from './LanguagesPanel'
import { RepoBreakdown } from './RepoBreakdown'
import { SectionError } from './SectionError'
import { LanguagesSkeleton } from './Skeletons'
import { StatTile } from './StatTile'
import { WeekdayChart } from './WeekdayChart'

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
  const activeShare = Math.round((summary.activeDays / summary.windowDays) * 100)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-[#262629] @[38rem]:grid-cols-4 @[55rem]:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]">
        <ActivityHero
          total={summary.total}
          previousTotal={summary.previousTotal}
          delta={summary.delta}
          sparkline={summary.sparkline}
          range={range}
        />
        <StatTile
          icon={<IconFlame size={15} className="text-orange-300" />}
          label="Racha actual"
          value={plural(summary.currentStreak, 'día', 'días')}
          caption={`Mejor: ${plural(summary.bestStreak, 'día', 'días')}`}
        />
        <StatTile
          icon={<IconCalendarCheck size={15} className="text-emerald-300" />}
          label="Días activos"
          value={
            <>
              {formatNumber(summary.activeDays)}{' '}
              <span className="text-sm font-normal text-gray-400">de {formatNumber(summary.windowDays)}</span>
            </>
          }
          caption={`${activeShare}% del periodo`}
        />
        <StatTile
          icon={<IconBook2 size={15} className="text-blue-300" />}
          label="Repos activos"
          value={formatNumber(summary.reposWithCommits)}
          caption={`de ${plural(summary.totalRepos, 'repo', 'repos')}`}
        />
        <StatTile
          icon={<IconGitPullRequest size={15} className="text-violet-300" />}
          label="Pull requests"
          value={formatNumber(summary.pullRequests.opened)}
          caption={pullRequestCaption(summary.pullRequests)}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 @[61rem]:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
        <div className={range === '7d' ? 'col-span-full' : 'col-span-full @[61rem]:col-span-1'}>
          <ActivityCalendar key={range} days={summary.days} range={range} />
        </div>
        {range !== '7d' && <WeekdayChart weekdays={summary.weekdays} />}

        <section
          aria-labelledby="activity-feed-title"
          className="min-w-0 rounded-xl border border-white/10 bg-[#111113] px-4 @[38rem]:px-5"
        >
          <h2 id="activity-feed-title" className="flex items-center gap-2 border-b border-white/10 py-4 text-sm font-semibold">
            <IconHistory size={17} className="text-gray-400" aria-hidden="true" />
            Actividad reciente
          </h2>
          {summary.feed.length === 0 ? (
            <EmptyActivity range={range} lastCommitDate={lastCommitDate} />
          ) : (
            <ActivityFeed key={range} items={summary.feed} nowIso={nowIso} limitReached={summary.feed.length === FEED_LIMIT} />
          )}
        </section>

        <div className="grid min-w-0 items-start gap-4 @[38rem]:grid-cols-2 @[61rem]:grid-cols-1">
          <RepoBreakdown perRepo={summary.perRepo} range={range} />
          <Suspense fallback={<LanguagesSkeleton />}>
            <LanguagesPanel />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
