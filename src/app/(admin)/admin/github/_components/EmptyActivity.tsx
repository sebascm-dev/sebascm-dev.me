'use client'

import { formatDayMonth, RANGE_LABELS, RANGE_SHORT_LABELS } from '@/lib/github/format'
import type { RangeKey } from '@/lib/github/types'
import { Button } from '@/components/admin/ui'
import { useRangeTransition } from './RangeTransition'

const WIDER_RANGE: Record<RangeKey, RangeKey | null> = {
  '7d': '30d',
  '30d': '90d',
  '90d': '12m',
  '12m': null,
}

interface EmptyActivityProps {
  range: RangeKey
  /** Madrid day (YYYY-MM-DD) of the latest commit in the previous window, if any */
  lastCommitDate: string | null
}

export function EmptyActivity({ range, lastCommitDate }: EmptyActivityProps) {
  const { changeRange } = useRangeTransition()
  const wider = WIDER_RANGE[range]

  return (
    <div className="flex flex-col items-start gap-1 py-6">
      <p className="text-sm font-medium text-ink">Sin commits en los {RANGE_LABELS[range]}</p>
      {lastCommitDate && (
        <p className="text-sm text-muted">Tu último commit fue el {formatDayMonth(lastCommitDate)}.</p>
      )}
      {wider && (
        <Button size="sm" className="mt-3" onClick={() => changeRange(wider)}>
          Ver {RANGE_SHORT_LABELS[wider]}
        </Button>
      )}
    </div>
  )
}
