import { IconCalendarCheck, IconChartBar, IconCode, IconFlame } from '@tabler/icons-react'
import { Suspense } from 'react'
import { summarizeActivity } from '@/lib/github/activity'
import { formatNumber, plural, RANGE_LABELS } from '@/lib/github/format'
import { madridDate } from '@/lib/github/range'
import { settle } from '@/lib/github/settle'
import { getActivitySnapshotData } from '@/lib/github/snapshot'
import type { Commit, DateWindow, RangeKey } from '@/lib/github/types'
import { LanguagesPanel } from './LanguagesPanel'
import { RepoBreakdown } from './RepoBreakdown'
import { SectionError } from './SectionError'
import { LanguagesSkeleton } from './Skeletons'
import { StatTile } from './StatTile'
import { WeekdayChart } from './WeekdayChart'

/** Suma las líneas añadidas y eliminadas de los commits propios dentro del rango seleccionado */
export function summarizeLineVolume(commits: Commit[], window: DateWindow) {
  let additions = 0
  let deletions = 0
  for (const commit of commits) {
    const day = madridDate(new Date(commit.committedAt))
    if (day >= window.start && day <= window.end) {
      additions += commit.additions
      deletions += commit.deletions
    }
  }
  return { additions, deletions, net: additions - deletions }
}

function formatRate(value: number) {
  return value.toLocaleString('es-ES', { maximumFractionDigits: 1 })
}

/** Vista analítica: constancia, ritmo diario, volumen de código, reparto por proyecto, día y lenguajes */
export async function AnalyticsSection({ range }: { range: RangeKey }) {
  const result = await settle(getActivitySnapshotData(range))

  if (!result.ok) {
    console.error('[admin/github] analytics failed to load', result.error)
    return <SectionError title="Análisis" error={result.error} />
  }

  const { data, windows } = result.value
  const summary = summarizeActivity(data, windows)
  const activeShare = Math.round((summary.activeDays / summary.windowDays) * 100)
  const commitsPerActiveDay = summary.activeDays > 0 ? formatRate(summary.total / summary.activeDays) : '0'
  const commitsPerCalendarDay = formatRate(summary.total / summary.windowDays)
  const volume = summarizeLineVolume(data.commits, windows.current)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-[#262629] @[46rem]:grid-cols-4">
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
          icon={<IconChartBar size={15} className="text-cyan-300" />}
          label="Media por día activo"
          value={commitsPerActiveDay}
          caption={`${commitsPerCalendarDay} commits/día natural`}
        />
        <StatTile
          icon={<IconCode size={15} className="text-violet-300" />}
          label="Líneas modificadas"
          value={
            <span className="inline-flex flex-wrap items-baseline gap-x-1.5 text-lg leading-7 @[30rem]:text-xl @[60rem]:text-2xl @[60rem]:leading-8">
              <span className="text-emerald-400">+{formatNumber(volume.additions)}</span>
              <span className="text-xs font-normal text-red-400 @[30rem]:text-sm">−{formatNumber(volume.deletions)}</span>
            </span>
          }
          caption={`Balance ${volume.net >= 0 ? '+' : '−'}${formatNumber(Math.abs(volume.net))} líneas`}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 @[61rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <RepoBreakdown perRepo={summary.perRepo} range={range} showShare />

        <div className="grid min-w-0 gap-4">
          <WeekdayChart weekdays={summary.weekdays} />
          <Suspense fallback={<LanguagesSkeleton />}>
            <LanguagesPanel />
          </Suspense>
        </div>
      </div>

      <p className="text-xs text-gray-400">
        Distribución calculada sobre los {RANGE_LABELS[range]} · Lenguajes medidos sobre el total de tus repositorios
      </p>
    </div>
  )
}
