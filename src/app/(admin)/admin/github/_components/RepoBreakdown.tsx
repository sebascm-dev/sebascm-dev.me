import { IconBook2 } from '@tabler/icons-react'
import { formatNumber, RANGE_LABELS } from '@/lib/github/format'
import type { RangeKey, RepoCount } from '@/lib/github/types'
import { PrivateMark } from './PrivateMark'

interface RepoBreakdownProps {
  perRepo: RepoCount[]
  range: RangeKey
}

/** Thin single-color bars with the value written on every row (no hover needed) */
export function RepoBreakdown({ perRepo, range }: RepoBreakdownProps) {
  const max = perRepo[0]?.count ?? 0

  return (
    <section aria-labelledby="repo-breakdown-title" className="min-w-0 rounded-xl border border-white/10 bg-[#111113] p-4 @[38rem]:px-5">
      <h2 id="repo-breakdown-title" className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <IconBook2 size={17} className="text-gray-400" aria-hidden="true" />
        Commits por repositorio
      </h2>

      {perRepo.length === 0 ? (
        <p className="text-sm text-gray-400">Sin commits en los {RANGE_LABELS[range]}</p>
      ) : (
        <ul className="scrollbar-thin max-h-96 space-y-3 overflow-y-auto">
          {perRepo.map((entry) => (
            <li key={entry.repo}>
              <div className="mb-1 flex items-center justify-between gap-3 text-[13px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  {entry.isPrivate && <PrivateMark />}
                  <span className="truncate font-[var(--font-fira-code)] text-gray-200" translate="no" title={entry.repo}>
                    {entry.repo}
                  </span>
                </span>
                <span className="shrink-0 text-white [font-variant-numeric:tabular-nums]">{formatNumber(entry.count)}</span>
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
