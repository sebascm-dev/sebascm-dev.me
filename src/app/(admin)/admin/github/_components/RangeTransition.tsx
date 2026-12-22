'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { dashboardHref, type DashboardView } from './navigation'
import type { RangeKey } from '@/lib/github/types'

interface RangeTransitionValue {
  isPending: boolean
  changeRange: (range: RangeKey) => void
  prefetchRange: (range: RangeKey) => void
}

const RangeTransitionContext = createContext<RangeTransitionValue | null>(null)

/** Shares one navigation transition between the range controls and the dimmed content */
export function RangeTransitionProvider({ children, view, repo }: { children: ReactNode; view?: DashboardView; repo?: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const prefetched = useRef<Set<string>>(new Set())

  const hrefFor = useCallback(
    (range: RangeKey) => dashboardHref(range, view, repo),
    [view, repo]
  )

  const changeRange = useCallback(
    (range: RangeKey) => {
      const href = hrefFor(range)
      startTransition(() => {
        router.replace(href, { scroll: false })
      })
    },
    [hrefFor, router]
  )

  const prefetchRange = useCallback(
    (range: RangeKey) => {
      const href = hrefFor(range)
      if (prefetched.current.has(href)) return
      prefetched.current.add(href)
      router.prefetch?.(href)
    },
    [hrefFor, router]
  )

  const value = useMemo(
    () => ({ isPending, changeRange, prefetchRange }),
    [isPending, changeRange, prefetchRange]
  )

  return <RangeTransitionContext.Provider value={value}>{children}</RangeTransitionContext.Provider>
}

export function useRangeTransition(): RangeTransitionValue {
  const value = useContext(RangeTransitionContext)
  if (!value) throw new Error('useRangeTransition must be used inside RangeTransitionProvider')
  return value
}

/** Keeps the previous render visible at reduced opacity while a new range loads */
export function PendingContent({ children }: { children: ReactNode }) {
  const { isPending } = useRangeTransition()

  return (
    <div
      aria-busy={isPending || undefined}
      className={`transition-opacity duration-200 motion-reduce:transition-none ${isPending ? 'opacity-60' : 'opacity-100'}`}
    >
      {children}
    </div>
  )
}
