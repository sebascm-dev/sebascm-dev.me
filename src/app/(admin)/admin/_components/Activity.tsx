import { Suspense } from 'react'
import Link from 'next/link'
import { IconAlertCircle, IconEye, IconFlame, IconHistory } from '@tabler/icons-react'
import { Card, CardTitle } from '@/components/admin/ui'
import { summarizeActivity } from '@/lib/github/activity'
import { plural } from '@/lib/github/format'
import { settle } from '@/lib/github/settle'
import { getActivitySnapshotData } from '@/lib/github/snapshot'
import { ActivityCalendar } from '../github/_components/ActivityCalendar'
import { ActivityFeed } from '../github/_components/ActivityFeed'
import { ActivityHero } from '../github/_components/ActivityHero'
import { IssueCount } from '../github/_components/Attention'
import { SectionError } from '../github/_components/SectionError'
import { StatTile, StatRow } from '../github/_components/StatTile'

const RANGE = '30d'
const FEED_ITEMS = 8

const load = async (range: '7d' | '30d') => {
  const result = await settle(getActivitySnapshotData(range))
  return result.ok ? summarizeActivity(result.value.data, result.value.windows) : null
}

/** «12 commits en 3 proyectos esta semana.» */
export async function WeekSummary() {
  const week = await load('7d')
  if (!week) return null
  if (!week.total) return <>Esta semana todavía no hay commits.</>
  return (
    <>
      <strong className="font-medium text-ink">{plural(week.total, 'commit', 'commits')}</strong> en{' '}
      <strong className="font-medium text-ink">{plural(week.reposWithCommits, 'proyecto', 'proyectos')}</strong> en los últimos 7 días.
    </>
  )
}

export async function Stats({ published, total }: { published: number; total: number }) {
  const month = await load(RANGE)
  return (
    <StatRow>
      <StatTile icon={<IconEye size={15} />} label="Fichas en la web" value={published} caption={`de ${plural(total, 'ficha', 'fichas')}`} />
      {month ? (
        <ActivityHero total={month.total} previousTotal={month.previousTotal} delta={month.delta} sparkline={month.sparkline} range={RANGE} />
      ) : (
        <StatTile icon={<IconHistory size={15} />} label="Commits" value="—" caption="GitHub no responde" />
      )}
      <StatTile
        icon={<IconFlame size={15} />}
        label="Racha actual"
        value={month ? plural(month.currentStreak, 'día', 'días') : '—'}
        caption={month ? `Mejor del mes: ${plural(month.bestStreak, 'día', 'días')}` : 'GitHub no responde'}
      />
      <StatTile
        icon={<IconAlertCircle size={15} />}
        label="Issues abiertas"
        value={
          <Suspense fallback="…">
            <IssueCount />
          </Suspense>
        }
        caption="En todos tus repositorios"
      />
    </StatRow>
  )
}

/** Lo último que se ha hecho en GitHub; el detalle completo está en su página. */
export async function RecentActivity() {
  const result = await settle(getActivitySnapshotData(RANGE))
  if (!result.ok) return <SectionError title="Actividad" error={result.error} />
  const { days, feed } = summarizeActivity(result.value.data, result.value.windows)
  return (
    <div className="@container grid gap-6">
      <ActivityCalendar days={days} range={RANGE} />
      <Card aria-labelledby="recent-title">
        <CardTitle
          id="recent-title"
          icon={IconHistory}
          aside={
            <Link href="/admin/github" className="rounded text-[13px] text-muted transition-colors hover:text-ink">
              Ver en GitHub
            </Link>
          }
        >
          Actividad reciente
        </CardTitle>
        <div className="px-4 py-1 sm:px-5">
          {feed.length ? (
            <ActivityFeed items={feed.slice(0, FEED_ITEMS)} nowIso={new Date().toISOString()} />
          ) : (
            <p className="py-4 text-muted">Sin actividad en los últimos 30 días.</p>
          )}
        </div>
      </Card>
    </div>
  )
}
