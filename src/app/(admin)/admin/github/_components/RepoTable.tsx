'use client'

import Link from 'next/link'
import { dashboardHref } from './navigation'
import { DEFAULT_RANGE } from '@/lib/github/range'
import { useState } from 'react'
import { IconChevronDown, IconChevronUp, IconSelector } from '@tabler/icons-react'
import { Card, SearchField, cx, inputClass } from '@/components/admin/ui'
import { formatNumber, formatRelative, plural } from '@/lib/github/format'
import type { RangeKey, RepoSummary } from '@/lib/github/types'
import { PrivateMark } from './PrivateMark'

type SortKey = 'name' | 'rangeCommits' | 'totalCommits' | 'pushedAt' | 'openIssues' | 'stars'
type SortDirection = 'asc' | 'desc'

interface RepoTableProps {
  range?: RangeKey
  repos: RepoSummary[]
  /** Commits per repository in the selected range; null when activity data failed to load */
  rangeCounts: Record<string, number> | null
  /** Server render time, so relative times match between server and client */
  nowIso: string
}

// En un móvil solo quedan tres columnas: el resto va debajo del nombre o en la ficha del repositorio.
const WIDE_ONLY = 'hidden @[56rem]:table-cell'

const COLUMNS: { key: SortKey | null; label: string; align: 'left' | 'right'; className?: string }[] = [
  { key: 'name', label: 'Repositorio', align: 'left' },
  { key: null, label: 'Lenguaje', align: 'left', className: WIDE_ONLY },
  { key: 'rangeCommits', label: 'Commits (rango)', align: 'right', className: 'w-24 @[56rem]:w-auto' },
  { key: 'totalCommits', label: 'Total', align: 'right', className: WIDE_ONLY },
  { key: 'pushedAt', label: 'Último push', align: 'right', className: 'w-28 @[56rem]:w-auto' },
  { key: 'openIssues', label: 'Issues', align: 'right', className: WIDE_ONLY },
  { key: 'stars', label: 'Estrellas', align: 'right', className: WIDE_ONLY },
]

function sortValue(repo: RepoSummary, key: SortKey, rangeCounts: RepoTableProps['rangeCounts']): string | number {
  switch (key) {
    case 'name':
      return repo.name.toLowerCase()
    case 'rangeCommits':
      return rangeCounts?.[repo.name] ?? 0
    case 'totalCommits':
      return repo.totalCommits
    case 'pushedAt':
      return repo.pushedAt ? Date.parse(repo.pushedAt) : 0
    case 'openIssues':
      return repo.openIssues
    case 'stars':
      return repo.stars
  }
}

export function RepoTable({ range = DEFAULT_RANGE, repos, rangeCounts, nowIso }: RepoTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'rangeCommits',
    direction: 'desc',
  })
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [language, setLanguage] = useState('')
  const languages = [...new Set(repos.flatMap(repo => repo.primaryLanguage ? [repo.primaryLanguage] : []))].sort()
  const now = new Date(nowIso)

  function handleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'name' ? 'asc' : 'desc' }
    )
  }

  const sorted = repos.filter(repo => {
    if (language && repo.primaryLanguage !== language) return false
    if (filter === 'private' && !repo.isPrivate) return false
    if (filter === 'public' && repo.isPrivate) return false
    if (filter === 'issues' && !repo.openIssues) return false
    if (filter === 'active' && !rangeCounts?.[repo.name]) return false
    return [repo.name, repo.description].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  }).sort((a, b) => {
    const left = sortValue(a, sort.key, rangeCounts)
    const right = sortValue(b, sort.key, rangeCounts)
    const primary =
      typeof left === 'string' ? left.localeCompare(right as string) : left - (right as number)
    if (primary !== 0) return sort.direction === 'asc' ? primary : -primary
    // Stable, meaningful tie-break: busier repositories first, then by name
    return b.totalCommits - a.totalCommits || a.name.localeCompare(b.name)
  })

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3 text-[13px]">
        <SearchField
          aria-label="Buscar repositorios" placeholder="Buscar por nombre o descripción…"
          className="min-w-52 flex-1"
          value={query} onChange={event => setQuery(event.target.value)}
        />
        <select aria-label="Filtrar proyectos" value={filter} onChange={event => setFilter(event.target.value)}
          className={inputClass} style={{ width: 'auto' }}>
          <option value="all">Todos</option>
          <option value="private">Privados</option>
          <option value="public">Públicos</option>
          <option value="issues">Con issues</option>
          <option value="active" disabled={!rangeCounts}>Con commits</option>
        </select>
        <select aria-label="Lenguaje principal" value={language} onChange={event => setLanguage(event.target.value)}
          className={inputClass} style={{ width: 'auto' }}>
          <option value="">Lenguajes</option>
          {languages.map(name => <option key={name}>{name}</option>)}
        </select>
        <span className="px-1 text-muted" role="status">{sorted.length} de {repos.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed text-[13px] @[56rem]:table-auto [font-variant-numeric:tabular-nums]">
          <caption className="sr-only">Repositorios</caption>
          <thead>
            <tr className="border-b border-line-soft text-xs text-muted">
              {COLUMNS.map(({ key, label, align, className }) => {
                const active = key !== null && sort.key === key
                const ariaSort = !key ? undefined : active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'
                return (
                  <th
                    key={label}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cx('px-3 py-3 font-medium first:pl-4 last:pr-4 @[56rem]:px-4', align === 'right' ? 'text-right' : 'text-left', className)}
                  >
                    {key ? (
                      <button
                        type="button"
                        onClick={() => handleSort(key)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded text-inherit [text-align:inherit] transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${active ? 'text-ink' : ''}`}
                      >
                        {label}
                        {active ? (
                          sort.direction === 'asc' ? <IconChevronUp size={12} aria-hidden="true" /> : <IconChevronDown size={12} aria-hidden="true" />
                        ) : (
                          <IconSelector size={12} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      label
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length} className="px-4 py-10 text-center text-muted">
                  No hay repositorios que coincidan con los filtros
                </td>
              </tr>
            ) : (
              sorted.map((repo) => (
                <tr key={repo.name} className="border-b border-line-soft transition-colors duration-150 last:border-0 hover:bg-hover">
                  <td className="py-3 pr-3 pl-4 @[56rem]:max-w-[34rem] @[56rem]:px-4">
                    <div className="flex items-center gap-1.5">
                      {repo.isPrivate && <PrivateMark />}
                      <Link
                        href={dashboardHref(range, 'repos', repo.name)}
                        prefetch={false}
                        translate="no"
                        className="truncate rounded font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {repo.name}
                      </Link>
                    </div>
                    {repo.description && (
                      <p className="mt-0.5 hidden truncate text-xs text-muted @[36rem]:block" title={repo.description}>
                        {repo.description}
                      </p>
                    )}
                    <p className="mt-0.5 truncate text-xs text-muted @[56rem]:hidden">
                      {[repo.primaryLanguage, repo.openIssues > 0 && plural(repo.openIssues, 'issue', 'issues')].filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className={cx(WIDE_ONLY, 'px-4 py-3 text-muted')}>{repo.primaryLanguage ?? '—'}</td>
                  <td className="px-3 py-3 text-right text-ink @[56rem]:px-4" data-testid="range-commits">
                    {rangeCounts === null ? '—' : formatNumber(rangeCounts[repo.name] ?? 0)}
                  </td>
                  <td className={cx(WIDE_ONLY, 'px-4 py-3 text-right text-muted')}>{formatNumber(repo.totalCommits)}</td>
                  <td className="py-3 pr-4 pl-3 text-right text-muted @[56rem]:px-4 @[56rem]:whitespace-nowrap" suppressHydrationWarning>
                    {repo.pushedAt ? formatRelative(repo.pushedAt, now) : '—'}
                  </td>
                  <td className={cx(WIDE_ONLY, 'px-4 py-3 text-right')} data-testid="issues">
                    {repo.openIssues === 0 ? (
                      <span className="text-muted">—</span>
                    ) : (
                      <a
                        href={`${repo.url}/issues`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-raised px-2.5 py-1 text-xs text-ink transition-colors duration-150 hover:bg-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {repo.openIssues}
                      </a>
                    )}
                  </td>
                  <td className={cx(WIDE_ONLY, 'px-4 py-3 text-right text-muted')}>{formatNumber(repo.stars)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
