import { IconGitCommit, IconArrowDownRight, IconArrowUpRight } from '@tabler/icons-react'
import { formatChange, formatNumber, PREVIOUS_RANGE_LABELS, RANGE_LABELS } from '@/lib/github/format'
import type { RangeKey } from '@/lib/github/types'
import { Sparkline } from './Sparkline'

interface ActivityHeroProps {
  total: number
  previousTotal: number
  delta: number | null
  sparkline: number[]
  range: RangeKey
}

/** Direction is carried by an arrow and a sign, never by color alone */
function DeltaLine({ total, previousTotal, delta, range }: Omit<ActivityHeroProps, 'sparkline'>) {
  const previous = PREVIOUS_RANGE_LABELS[range]

  if (delta === null) {
    return <p className="text-xs text-gray-400">Sin commits en el periodo anterior</p>
  }
  if (delta === 0) {
    return <p className="text-xs text-gray-400">Igual que los {previous}</p>
  }

  const isUp = delta > 0
  const Icon = isUp ? IconArrowUpRight : IconArrowDownRight
  const tone = isUp ? 'text-emerald-400' : 'text-red-400'

  return (
    <p className="flex flex-wrap items-center gap-1 text-xs">
      <Icon size={16} aria-hidden="true" className={tone} />
      <span className={`font-medium ${tone}`}>{formatChange(total, previousTotal)}</span>
      <span className="text-gray-400">vs {previous}</span>
    </p>
  )
}

export function ActivityHero({ total, previousTotal, delta, sparkline, range }: ActivityHeroProps) {
  return (
    <section
      aria-labelledby="activity-hero-title"
      className="col-span-full flex min-w-0 flex-col gap-1 bg-linear-to-r from-[#102025] to-[#111113] px-4 py-4 @[55rem]:col-span-1 @[65rem]:px-5"
    >
      <h2 id="activity-hero-title" className="flex items-center gap-1.5 text-xs text-cyan-200">
        <IconGitCommit size={15} aria-hidden="true" />
        Commits · {RANGE_LABELS[range]}
      </h2>
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xl leading-8 font-semibold tabular-nums">{formatNumber(total)}</p>
        <Sparkline values={sparkline} width={90} height={30} />
      </div>
      <DeltaLine total={total} previousTotal={previousTotal} delta={delta} range={range} />
    </section>
  )
}
