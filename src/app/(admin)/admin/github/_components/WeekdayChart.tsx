import { IconChartBar } from '@tabler/icons-react'
import { Card, CardTitle } from '@/components/admin/ui'
import { formatNumber, plural } from '@/lib/github/format'
import type { WeekdayCount } from '@/lib/github/types'

const CHART_HEIGHT = 100

interface WeekdayChartProps {
  weekdays: WeekdayCount[]
}

/** Monday → Sunday columns; the busiest day is highlighted, every value is in the hidden list */
export function WeekdayChart({ weekdays }: WeekdayChartProps) {
  const max = weekdays.reduce((highest, day) => Math.max(highest, day.count), 0)
  const peak = max > 0 ? weekdays.find((day) => day.count === max) : undefined

  return (
    <Card aria-labelledby="weekday-chart-title" className="self-stretch">
      <CardTitle id="weekday-chart-title" icon={IconChartBar}>
        Commits por día de la semana
      </CardTitle>
      <div className="p-4 @[38rem]:px-5">

      <div aria-hidden="true" className="mt-auto flex items-end justify-between gap-2" style={{ height: CHART_HEIGHT + 18 }}>
        {weekdays.map((day) => {
          const height = day.count === 0 ? 0 : Math.max(3, Math.round((day.count / max) * CHART_HEIGHT))
          return (
            <div key={day.weekday} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className={`text-[11px] tabular-nums ${day === peak ? 'text-ink' : 'text-muted'}`}>{formatNumber(day.count)}</span>
              <span className={`w-full max-w-6 rounded-t-[4px] ${day === peak ? 'bg-data' : 'bg-[#285d69]'}`} style={{ height }} />
            </div>
          )
        })}
      </div>

      <div aria-hidden="true" className="flex justify-between gap-2 border-t border-line-soft pt-1.5 text-[11px] text-muted">
        {weekdays.map((day) => (
          <span key={day.weekday} className="flex-1 text-center">
            {day.name.slice(0, 3)}
          </span>
        ))}
      </div>

      <ul className="sr-only">
        {weekdays.map((day) => (
          <li key={day.weekday}>
            {day.name}: {plural(day.count, 'commit', 'commits')}
          </li>
        ))}
      </ul>
      </div>
    </Card>
  )
}
