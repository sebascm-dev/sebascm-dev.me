'use client'

import { useState, type ReactNode } from 'react'
import {
  IconBook2,
  IconGitCommit,
  IconGitMerge,
  IconGitPullRequest,
  IconGitPullRequestClosed,
  IconGitPullRequestDraft,
  IconTag,
} from '@tabler/icons-react'
import { Button, segmentedClass } from '@/components/admin/ui'
import { formatRelative } from '@/lib/github/format'
import type { FeedItem, PullRequest } from '@/lib/github/types'
import { PrivateMark } from './PrivateMark'

const PAGE_SIZE = 10

interface ActivityFeedProps {
  grouped?: boolean
  /** Hides the repository name and private lock on rows when already inside a single-repo view */
  hideRepo?: boolean
  items: FeedItem[]
  /** Server render time, so relative times match between server and client */
  nowIso: string
  /** True when the feed was capped, so the count is not read as the total number of events */
  limitReached?: boolean
}

function pullRequestPresentation(pullRequest: PullRequest) {
  if (pullRequest.state === 'MERGED') return { Icon: IconGitMerge, label: 'Fusionada' }
  if (pullRequest.state === 'CLOSED') return { Icon: IconGitPullRequestClosed, label: 'Cerrada' }
  if (pullRequest.isDraft) return { Icon: IconGitPullRequestDraft, label: 'Borrador' }
  return { Icon: IconGitPullRequest, label: 'Abierta' }
}

function Separator() {
  return <span aria-hidden="true">·</span>
}

function Row({
  href,
  icon,
  title,
  meta,
  titleAttribute,
  time,
}: {
  href: string
  icon: ReactNode
  title: ReactNode
  meta: ReactNode
  titleAttribute?: string
  time: ReactNode
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="-mx-2 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 @[38rem]:grid-cols-[auto_minmax(0,1fr)_auto] rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className="row-span-2 mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-raised text-muted">{icon}</span>
      <span className="min-w-0">
        <span className="line-clamp-2 [overflow-wrap:anywhere] text-[13px] @[38rem]:block @[38rem]:truncate leading-5 text-ink" title={titleAttribute}>
          {title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 [overflow-wrap:anywhere] text-xs text-muted">{meta}</span>
      </span>
      <span className="pt-0.5 text-xs text-muted">{time}</span>
    </a>
  )
}

function FeedRow({ item, now, grouped }: { item: FeedItem; now: Date; grouped: boolean }) {
  const time = (
    <time dateTime={item.date} suppressHydrationWarning>
      {formatRelative(item.date, now)}
    </time>
  )

  switch (item.kind) {
    case 'commit': {
      const { commit } = item
      return (
        <Row
          time={time}
          href={commit.url}
          icon={<IconGitCommit size={18} aria-hidden="true" />}
          titleAttribute={commit.message}
          title={commit.message}
      meta={
            <>
              {!grouped && (
                <>
                  {commit.isPrivate && <PrivateMark />}
                  <span translate="no" className="text-muted">{commit.repo}</span>
                  <Separator />
                </>
              )}
              <span translate="no">{commit.branch}</span>
              <Separator />
              <span className="font-mono text-[11px]">{commit.oid.slice(0, 7)}</span>
              <Separator />
              <span className="inline-flex gap-1.5 tabular-nums">
                <span className="text-ok">+{commit.additions}</span>
                <span className="text-bad">−{commit.deletions}</span>
              </span>
            </>
          }
        />
      )
    }

    case 'pull-request': {
      const { pullRequest } = item
      const { Icon, label } = pullRequestPresentation(pullRequest)
      return (
        <Row
          time={time}
          href={pullRequest.url}
          icon={<Icon size={18} aria-hidden="true" />}
          titleAttribute={pullRequest.title}
          title={
            <>
              <span className="text-muted">#{pullRequest.number}</span> {pullRequest.title}{' '}
              <span className="ml-1 rounded-full border border-line px-2 py-px text-[11px] text-ink">
                {label}
              </span>
            </>
          }
          meta={
            grouped ? (
              <span>Pull request</span>
            ) : (
              <>
                {pullRequest.isPrivate && <PrivateMark />}
                <span translate="no">{pullRequest.repo}</span>
              </>
            )
          }
        />
      )
    }

    case 'release': {
      const { release } = item
      return (
        <Row
          time={time}
          href={release.url}
          icon={<IconTag size={18} aria-hidden="true" />}
          title={`Release ${release.name || release.tagName}`}
          meta={
            grouped ? (
              <span className="font-mono text-[11px]">{release.tagName}</span>
            ) : (
              <>
                {release.isPrivate && <PrivateMark />}
                <span translate="no">{release.repo}</span>
              </>
            )
          }
        />
      )
    }

    case 'repo-created': {
      const { repo } = item
      return (
        <Row
          time={time}
          href={repo.url}
          icon={<IconBook2 size={18} aria-hidden="true" />}
          title={
            <>
              Repositorio creado <Separator />{' '}
              <span translate="no">{repo.repo}</span>
            </>
          }
          meta={repo.isPrivate && <PrivateMark />}
        />
      )
    }
  }
}

function projectName(item: FeedItem) {
  switch (item.kind) {
    case 'commit': return item.commit.repo
    case 'pull-request': return item.pullRequest.repo
    case 'release': return item.release.repo
    case 'repo-created': return item.repo.repo
  }
}

function isItemPrivate(item: FeedItem) {
  switch (item.kind) {
    case 'commit': return item.commit.isPrivate
    case 'pull-request': return item.pullRequest.isPrivate
    case 'release': return item.release.isPrivate
    case 'repo-created': return item.repo.isPrivate
  }
}

export function ActivityFeed({ grouped = false, hideRepo = false, items, nowIso, limitReached = false }: ActivityFeedProps) {
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [byProject, setByProject] = useState(grouped)
  const omitRepoOnRow = byProject || hideRepo
  const now = new Date(nowIso)
  const shown = items.slice(0, visible)

  const groups = new Map<string, FeedItem[]>()
  for (const item of shown) {
    const key = byProject ? projectName(item) : ''
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }

  return (
    <div>
      {grouped && (
        <div className="py-3">
          <div className={segmentedClass} role="group" aria-label="Orden">
          {[true, false].map((group) => (
            <button
              type="button"
              key={String(group)}
              onClick={() => setByProject(group)}
              aria-pressed={byProject === group}
            >
              {group ? 'Por proyecto' : 'Cronológica'}
            </button>
          ))}
          </div>
        </div>
      )}
      <div className={byProject ? 'space-y-3 pb-2' : 'pb-1'}>
        {[...groups].map(([project, events]) => (
          <div key={project || 'chronological'}>
            {project && (
              <h3 className="mb-1 flex items-center justify-between gap-2 rounded-md bg-raised px-2.5 py-1.5 text-xs font-medium text-ink">
                <span className="flex min-w-0 items-center gap-1.5">
                  {isItemPrivate(events[0]) && <PrivateMark />}
                  <span className="truncate" translate="no">{project}</span>
                </span>
                <span className="tabular-nums text-muted">{events.length}</span>
              </h3>
            )}
            <ul className="divide-y divide-line-soft">
              {events.map((item) => (
                <li key={item.id}>
                  <FeedRow item={item} now={now} grouped={omitRepoOnRow} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {items.length > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 border-t border-line py-3">
          <p className="text-xs text-muted" aria-live="polite">
            {limitReached
              ? `Mostrando ${shown.length} de los ${items.length} más recientes`
              : `Mostrando ${shown.length} de ${items.length}`}
          </p>
          {visible < items.length && (
            <Button size="sm" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
              Ver más
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
