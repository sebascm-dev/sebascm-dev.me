import Link from 'next/link'
import { dashboardHref } from './navigation'
import { IconBook2 } from '@tabler/icons-react'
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
    <section aria-labelledby="repo-breakdown-title" className="min-w-0 self-stretch rounded-xl border border-white/10 bg-[#111113] p-4 @[38rem]:px-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="repo-breakdown-title" className="flex items-center gap-2 text-sm font-semibold">
          <IconBook2 size={17} className="text-gray-400" aria-hidden="true" />
          {compact ? 'Proyectos más activos' : 'Commits por repositorio'}
        </h2>
        {compact && <Link href={dashboardHref(range, 'repos')} className="text-xs text-cyan-300 hover:underline">Ver todos</Link>}
      </div>

      {perRepo.length === 0 ? (
        <p className="text-sm text-gray-400">Sin commits en los {RANGE_LABELS[range]}</p>
      ) : (
        <ul className={compact ? 'space-y-2' : 'scrollbar-thin max-h-96 space-y-3 overflow-y-auto'}>
          {shown.map((entry) => (
            <li key={entry.repo}>
              <div className="mb-1 flex items-center justify-between gap-3 text-[13px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  {entry.isPrivate && <PrivateMark />}
                  <Link href={dashboardHref(range, 'repos', entry.repo)} prefetch={false} className="truncate text-gray-200 hover:text-cyan-300" translate="no" title={entry.repo}>
                    {entry.repo}
                  </Link>
                </span>
                <span className="shrink-0 [font-variant-numeric:tabular-nums]">
                  <span className="text-white">{formatNumber(entry.count)}</span>
                  {showShare && total > 0 && (
                    <span className="ml-1.5 text-xs text-gray-400">{formatPercent(entry.count / total)}</span>
                  )}
                </span>
              </div>
              <div className="h-1 rounded-full bg-white/6" aria-hidden="true">
                <div
                  className="h-1 rounded-full min-w-px bg-cyan-400/80"
                  style={{ width: `${(entry.count / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
