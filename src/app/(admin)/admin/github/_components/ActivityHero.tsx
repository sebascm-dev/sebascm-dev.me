import { IconGitCommit, IconArrowDownRight, IconArrowUpRight } from '@tabler/icons-react'
import { formatChange, formatNumber, PREVIOUS_RANGE_LABELS, RANGE_LABELS } from '@/lib/github/format'
import type { RangeKey } from '@/lib/github/types'
import { Sparkline } from './Sparkline'
import { StatTile } from './StatTile'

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
    return <p>Sin commits en el periodo anterior</p>
  }
  if (delta === 0) {
    return <p>Igual que los {previous}</p>
  }

  const isUp = delta > 0
  const Icon = isUp ? IconArrowUpRight : IconArrowDownRight
  const tone = isUp ? 'text-ok' : 'text-bad'

  return (
    <p className="flex flex-wrap items-center gap-1">
      <Icon size={16} aria-hidden="true" className={tone} />
      <span className={`font-medium ${tone}`}>{formatChange(total, previousTotal)}</span>
      <span>vs {previous}</span>
    </p>
  )
}

export function ActivityHero({ total, previousTotal, delta, sparkline, range }: ActivityHeroProps) {
  return (
    <StatTile
      icon={<IconGitCommit size={15} />}
      label={
        <span>
          Commits<span className="hidden @[32rem]:inline @[46rem]:hidden @[60rem]:inline"> · {RANGE_LABELS[range]}</span>
        </span>
      }
      value={formatNumber(total)}
      aside={
        <span className="hidden @[32rem]:block">
          <Sparkline values={sparkline} width={96} height={32} />
        </span>
      }
      caption={<DeltaLine total={total} previousTotal={previousTotal} delta={delta} range={range} />}
    />
  )
}
