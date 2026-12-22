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
import { formatRelative } from '@/lib/github/format'
import type { FeedItem, PullRequest } from '@/lib/github/types'
import { PrivateMark } from './PrivateMark'

const PAGE_SIZE = 10

interface ActivityFeedProps {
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
      className="-mx-2 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 @[38rem]:grid-cols-[auto_minmax(0,1fr)_auto] rounded-lg px-2 py-2.5 transition-colors duration-150 hover:bg-[#141414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
    >
      <span className="row-span-2 mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-cyan-400/8 text-cyan-300">{icon}</span>
      <span className="min-w-0">
        <span className="line-clamp-2 [overflow-wrap:anywhere] text-[13px] @[38rem]:block @[38rem]:truncate leading-5 text-gray-100" title={titleAttribute}>
          {title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 [overflow-wrap:anywhere] text-xs text-gray-400">{meta}</span>
      </span>
      <span className="pt-0.5 text-xs text-gray-400">{time}</span>
    </a>
  )
}

function FeedRow({ item, now }: { item: FeedItem; now: Date }) {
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
              {commit.isPrivate && <PrivateMark />}
              <span translate="no" className="text-gray-300">{commit.repo}</span>
              <Separator />
              <span translate="no">{commit.branch}</span>
              <Separator />
              <span className="font-mono text-[11px]">{commit.oid.slice(0, 7)}</span>
              <Separator />
              <span className="inline-flex gap-1.5 tabular-nums">
                <span className="text-emerald-400">+{commit.additions}</span>
                <span className="text-red-400">−{commit.deletions}</span>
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
              <span className="font-[var(--font-fira-code)]">
                #{pullRequest.number} {pullRequest.title}
              </span>{' '}
              <span className="ml-1 rounded-full border border-[#2a2a2a] px-2 py-px text-[11px] text-gray-200">
                {label}
              </span>
            </>
          }
          meta={
            <>
              {pullRequest.isPrivate && <PrivateMark />}
              <span translate="no">{pullRequest.repo}</span>
            </>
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
            <>
              {release.isPrivate && <PrivateMark />}
              <span translate="no">{release.repo}</span>
            </>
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
              <span className="font-[var(--font-fira-code)]" translate="no">{repo.repo}</span>
            </>
          }
          meta={repo.isPrivate && <PrivateMark />}
        />
      )
    }
  }
}

export function ActivityFeed({ items, nowIso, limitReached = false }: ActivityFeedProps) {
  const [visible, setVisible] = useState(PAGE_SIZE)
  const now = new Date(nowIso)
  const shown = items.slice(0, visible)

  return (
    <div>
      <ul className="divide-y divide-[#1a1a1a]">
        {shown.map((item) => (
          <li key={item.id}>
            <FeedRow item={item} now={now} />
          </li>
        ))}
      </ul>

      {items.length > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 border-t border-white/10 py-3">
          <p className="text-xs text-gray-400" aria-live="polite">
            {limitReached
              ? `Mostrando ${shown.length} de los ${items.length} más recientes`
              : `Mostrando ${shown.length} de ${items.length}`}
          </p>
          {visible < items.length && (
            <button
              type="button"
              onClick={() => setVisible((count) => count + PAGE_SIZE)}
              className="cursor-pointer rounded-lg border border-[#262626] px-3 py-1.5 text-xs text-gray-200 transition-colors duration-150 hover:border-[#22d3ee]/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              Ver más
            </button>
          )}
        </div>
      )}
    </div>
  )
}
