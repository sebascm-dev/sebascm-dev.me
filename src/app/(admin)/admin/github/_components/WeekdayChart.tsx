import { IconChartBar } from '@tabler/icons-react'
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
    <section aria-labelledby="weekday-chart-title" className="flex flex-col self-stretch rounded-xl border border-white/10 bg-[#111113] p-4 @[38rem]:px-5">
      <h2 id="weekday-chart-title" className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <IconChartBar size={17} className="text-gray-400" aria-hidden="true" />
        Commits por día de la semana
      </h2>

      <div aria-hidden="true" className="mt-auto flex items-end justify-between gap-2" style={{ height: CHART_HEIGHT + 18 }}>
        {weekdays.map((day) => {
          const height = day.count === 0 ? 0 : Math.max(3, Math.round((day.count / max) * CHART_HEIGHT))
          return (
            <div key={day.weekday} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className={`text-[11px] tabular-nums ${day === peak ? 'text-cyan-300' : 'text-gray-400'}`}>{formatNumber(day.count)}</span>
              <span className={`w-full max-w-6 rounded-t-[4px] ${day === peak ? 'bg-cyan-400' : 'bg-[#285d69]'}`} style={{ height }} />
            </div>
          )
        })}
      </div>

      <div aria-hidden="true" className="flex justify-between gap-2 border-t border-[#1f1f1f] pt-1.5 text-[11px] text-gray-400">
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
    </section>
  )
}
