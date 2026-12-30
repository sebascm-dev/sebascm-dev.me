import Link from 'next/link'
import { dashboardHref } from './navigation'
import { IconBook2 } from '@tabler/icons-react'
import { Card, CardTitle } from '@/components/admin/ui'
import { formatNumber, formatPercent, RANGE_LABELS } from '@/lib/github/format'
import type { RangeKey, RepoCount } from '@/lib/github/types'
import { PrivateMark } from './PrivateMark'

interface RepoBreakdownProps {
  perRepo: RepoCount[]
  compact?: boolean
  showShare?: boolean
  range: RangeKey
}

/** Thin single-color bars with the value written on every row (no hover needed) */
export function RepoBreakdown({ perRepo, range, compact = false, showShare = false }: RepoBreakdownProps) {
  const shown = compact ? perRepo.slice(0, 5) : perRepo
  const max = perRepo[0]?.count ?? 0
  const total = showShare ? perRepo.reduce((sum, entry) => sum + entry.count, 0) : 0

  return (
    <Card aria-labelledby="repo-breakdown-title" className="self-stretch">
      <CardTitle
        id="repo-breakdown-title"
        icon={IconBook2}
        aside={
          compact && (
            <Link href={dashboardHref(range, 'repos')} className="rounded text-[13px] text-muted transition-colors hover:text-ink">
              Ver todos
            </Link>
          )
        }
      >
        {compact ? 'Proyectos más activos' : 'Commits por repositorio'}
      </CardTitle>
      <div className="p-4 @[38rem]:px-5">

      {perRepo.length === 0 ? (
        <p className="text-sm text-muted">Sin commits en los {RANGE_LABELS[range]}</p>
      ) : (
        <ul className={compact ? 'space-y-3' : 'scrollbar-thin max-h-120 space-y-3.5 overflow-y-auto'}>
          {shown.map((entry) => (
            <li key={entry.repo}>
              <div className="mb-1 flex items-center justify-between gap-3 text-[13px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  {entry.isPrivate && <PrivateMark />}
                  <Link href={dashboardHref(range, 'repos', entry.repo)} prefetch={false} className="truncate hover:underline" translate="no" title={entry.repo}>
                    {entry.repo}
                  </Link>
                </span>
                <span className="shrink-0 [font-variant-numeric:tabular-nums]">
                  <span className="text-ink">{formatNumber(entry.count)}</span>
                  {showShare && total > 0 && (
                    <span className="ml-1.5 text-xs text-muted">{formatPercent(entry.count / total)}</span>
                  )}
                </span>
              </div>
              <div className="h-1 rounded-full bg-raised" aria-hidden="true">
                <div
                  className="h-1 rounded-full min-w-px bg-data"
                  style={{ width: `${(entry.count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      </div>
    </Card>
  )
}
