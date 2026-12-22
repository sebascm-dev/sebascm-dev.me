import Link from 'next/link'
import type { ReactNode } from 'react'
import { IconArrowLeft, IconExternalLink } from '@tabler/icons-react'
import { buildFeed, FEED_LIMIT } from '@/lib/github/activity'
import { formatRelative } from '@/lib/github/format'
import { getBranches, getProjects, getRuns, runState } from '@/lib/github/operations'
import { settle } from '@/lib/github/settle'
import type { ActivityData, RangeKey, RangeWindows, RepoSummary } from '@/lib/github/types'
import { ActivityFeed } from './ActivityFeed'
import { dashboardHref } from './navigation'

function Panel({ title, href, children }: { title: string; href: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-white/10 bg-[#111113] px-4 py-3">
      <a href={href} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-between gap-2 py-1 text-sm font-semibold hover:text-cyan-300">
        {title}<IconExternalLink size={15} className="text-gray-400" aria-hidden="true" />
      </a>
      <div className="scrollbar-thin mt-2 max-h-64 divide-y divide-white/5 overflow-y-auto text-xs text-gray-400">
        {children}
      </div>
    </section>
  )
}

function Entry({ url, title, note }: { url: string; title: string; note: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="block py-2 hover:text-cyan-300" title={title}>
      <span className="block truncate text-[13px] text-gray-200">{title}</span>
      <span className="mt-1 block truncate">{note}</span>
    </a>
  )
}

interface Props {
  repo: RepoSummary
  range: RangeKey
  activity: { data: ActivityData; windows: RangeWindows } | null
}

export async function RepoDetail({ repo, range, activity }: Props) {
  const [projects, branches] = await Promise.all([settle(getProjects()), settle(getBranches(repo.name))])
  const project = projects.ok ? projects.value.find(item => item.name === repo.name) : null
  const runs = project ? await settle(getRuns(project)) : null
  const commits = activity?.data.commits.filter(commit => commit.repo === repo.name) ?? []
  const feed = activity ? buildFeed({
    ...activity.data, commits, pullRequests: [], releases: [], repoCreations: [],
  }, activity.windows.current) : []
  const releases = activity?.data.releases.filter(release => release.repo === repo.name)
  const unavailable = 'Datos no disponibles'
  const branch = project?.defaultBranchRef?.name
  return (
    <div className="space-y-4">
      <Link href={dashboardHref(range, 'repos')} className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-white">
        <IconArrowLeft size={14} /> Repositorios
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold [overflow-wrap:anywhere]" translate="no">{repo.name}</h2>
        <a className="text-xs text-cyan-300" href={repo.url} target="_blank" rel="noopener noreferrer">Abrir en GitHub ↗</a>
      </div>
      <div className="grid items-start gap-4 @[55rem]:grid-cols-[1.5fr_1fr]">
        <div className="grid min-w-0 gap-4">
          <section className="min-w-0 rounded-xl border border-white/10 bg-[#111113] px-4 pt-4">
            <h3 className="mb-2 text-sm font-semibold">Tus commits del periodo · {branch ?? 'Rama principal'}</h3>
            {feed.length ? <ActivityFeed items={feed} nowIso={new Date().toISOString()} limitReached={feed.length === FEED_LIMIT} />
              : <p className="pb-4 text-xs text-gray-400">{activity ? 'Sin commits en este periodo' : unavailable}</p>}
          </section>
          <Panel title="Últimas versiones" href={repo.url + '/releases'}>
            {releases?.length ? releases.map(release => (
              <Entry key={release.url} url={release.url} title={release.name || release.tagName}
                note={release.tagName + ' · ' + formatRelative(release.publishedAt)} />
            )) : releases ? 'Sin versiones publicadas' : unavailable}
          </Panel>
        </div>
        <div className="grid min-w-0 gap-4">
          <Panel title={'GitHub Actions · ' + (branch ?? 'Rama principal')} href={repo.url + '/actions'}>
            {runs?.ok ? runs.value.length ? runs.value.map(run => (
              <Entry key={run.workflow_id} url={run.html_url} title={run.name}
                note={runState(run) + ' · ' + formatRelative(run.created_at)} />
            )) : 'Sin ejecuciones en la rama principal' : 'No se pudo consultar Actions'}
          </Panel>
          <Panel title={'Pull requests abiertas · ' + (project?.pullRequests.totalCount ?? '—')} href={repo.url + '/pulls'}>
            {project ? project.pullRequests.nodes.map(pr => (
              <Entry key={pr.url} url={pr.url} title={pr.title} note={'#' + pr.number + (pr.isDraft ? ' · Borrador' : ' · Abierta')} />
            )) : unavailable}
            {project?.pullRequests.totalCount === 0 && 'Sin pull requests abiertas'}
          </Panel>
          <Panel title={'Issues abiertas · ' + (project?.issues.totalCount ?? '—')} href={repo.url + '/issues'}>
            {project ? project.issues.nodes.map(issue => (
              <Entry key={issue.url} url={issue.url} title={issue.title} note={'#' + issue.number} />
            )) : unavailable}
            {project?.issues.totalCount === 0 && 'Sin issues abiertas'}
          </Panel>
          <Panel title={'Ramas · ' + (branches.ok ? branches.value.totalCount : '—')} href={repo.url + '/branches'}>
            {branches.ok ? branches.value.nodes.map(ref => (
              <Entry key={ref.name} url={ref.target.url}
                title={ref.name + (ref.name === branch ? ' · Principal' : '')}
                note={formatRelative(ref.target.committedDate) + ' · ' + ref.target.messageHeadline} />
            )) : unavailable}
            {branches.ok && !branches.value.totalCount && 'Sin ramas'}
          </Panel>
        </div>
      </div>
      <p className="text-xs text-gray-400">Estado actual del proyecto. Se muestran hasta 8 issues y PR por sección, 30 ramas, 10 versiones y la última ejecución por flujo entre las 30 más recientes. Abre cada sección para ver más en GitHub.</p>
    </div>
  )
}
