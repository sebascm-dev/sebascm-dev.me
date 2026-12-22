'use client'

import Link from 'next/link'
import { dashboardHref } from './navigation'
import { DEFAULT_RANGE } from '@/lib/github/range'
import { useState } from 'react'
import { IconChevronDown, IconChevronUp, IconSelector } from '@tabler/icons-react'
import { formatNumber, formatRelative } from '@/lib/github/format'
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

const COLUMNS: { key: SortKey | null; label: string; align: 'left' | 'right' }[] = [
  { key: 'name', label: 'Repositorio', align: 'left' },
  { key: null, label: 'Lenguaje', align: 'left' },
  { key: 'rangeCommits', label: 'Commits (rango)', align: 'right' },
  { key: 'totalCommits', label: 'Total', align: 'right' },
  { key: 'pushedAt', label: 'Último push', align: 'right' },
  { key: 'openIssues', label: 'Issues', align: 'right' },
  { key: 'stars', label: 'Estrellas', align: 'right' },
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
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111113]">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3 text-xs">
        <input
          type="search" aria-label="Buscar repositorios" placeholder="Buscar por nombre o descripción…"
          className="h-9 min-w-48 flex-1 rounded-lg border border-white/10 bg-black/25 px-3 focus:outline-cyan-400"
          value={query} onChange={event => setQuery(event.target.value)}
        />
        <select aria-label="Filtrar proyectos" value={filter} onChange={event => setFilter(event.target.value)}
          className="h-9 rounded-lg border border-white/10 bg-[#18181b] px-2">
          <option value="all">Todos</option>
          <option value="private">Privados</option>
          <option value="public">Públicos</option>
          <option value="issues">Con issues</option>
          <option value="active" disabled={!rangeCounts}>Con commits</option>
        </select>
        <select aria-label="Lenguaje principal" value={language} onChange={event => setLanguage(event.target.value)}
          className="h-9 max-w-full rounded-lg border border-white/10 bg-[#18181b] px-2">
          <option value="">Lenguajes</option>
          {languages.map(name => <option key={name}>{name}</option>)}
        </select>
        <span className="px-1 text-gray-400" role="status">{sorted.length} de {repos.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[13px] [font-variant-numeric:tabular-nums]">
          <caption className="sr-only">Repositorios</caption>
          <thead>
            <tr className="border-b border-[#1f1f1f] text-xs text-gray-400">
              {COLUMNS.map(({ key, label, align }) => {
                const active = key !== null && sort.key === key
                const ariaSort = !key ? undefined : active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'
                return (
                  <th
                    key={label}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`px-4 py-3 font-medium ${align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {key ? (
                      <button
                        type="button"
                        onClick={() => handleSort(key)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${active ? 'text-[#22d3ee]' : ''}`}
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
                <td colSpan={COLUMNS.length} className="px-4 py-10 text-center text-gray-400">
                  No hay repositorios que coincidan con los filtros
                </td>
              </tr>
            ) : (
              sorted.map((repo) => (
                <tr key={repo.name} className="border-b border-white/5 transition-colors duration-150 last:border-0 hover:bg-white/5">
                  <td className="sticky left-0 max-w-[48vw] bg-[#111113] px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {repo.isPrivate && <PrivateMark />}
                      <Link
                        href={dashboardHref(range, 'repos', repo.name)}
                        prefetch={false}
                        translate="no"
                        className="truncate rounded font-medium text-white transition-colors duration-150 hover:text-[#22d3ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                      >
                        {repo.name}
                      </Link>
                    </div>
                    {repo.description && (
                      <p className="mt-0.5 max-w-[min(42vw,20rem)] truncate text-xs text-gray-400" title={repo.description}>
                        {repo.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-400">{repo.primaryLanguage ?? '—'}</td>
                  <td className="px-4 py-3 text-right text-white" data-testid="range-commits">
                    {rangeCounts === null ? '—' : formatNumber(rangeCounts[repo.name] ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-400">{formatNumber(repo.totalCommits)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-gray-400" suppressHydrationWarning>
                    {repo.pushedAt ? formatRelative(repo.pushedAt, now) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right" data-testid="issues">
                    {repo.openIssues === 0 ? (
                      <span className="text-gray-400">—</span>
                    ) : (
                      <a
                        href={`${repo.url}/issues`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-400 transition-colors duration-150 hover:bg-amber-500/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
                      >
                        {repo.openIssues}
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-400">{formatNumber(repo.stars)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
