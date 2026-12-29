// Pure derivations for the public hero activity graph. Safe on the server and the client.
// Built from real commits (the same list the admin dashboard uses): one point per day, with
// the real commits of the 30 days that end on it and a smoothed value that the curve draws.
import { addDays, madridDate } from './range'
import type { Commit, DateWindow, RepoCreation } from './types'

/** Days drawn in the hero (52 weeks) */
export const HERO_DAYS = 364

/** Length of the rolling range behind every point: reads like "commits per month" without monthly jumps */
export const ROLLING_DAYS = 30

/** Gaussian smoothing of the drawn curve: spread (days) and how far the kernel reaches */
const SMOOTHING_SIGMA_DAYS = 6
// 4 sigmas: past this the weights are negligible, so the curve reaches zero without a visible cut
const SMOOTHING_RADIUS_DAYS = 24

/** Days lit around each commit when a repo is highlighted, so a single day is still visible */
const HIGHLIGHT_RADIUS_DAYS = 2

/** Headroom above the highest point so peak crests never clip against the top of the chart */
const HEADROOM = 1.25

/**
 * Logarithmic compression for the drawn height. A square root still lets an extreme
 * burst (e.g. 2000 commits/month) flatten regular active months (25-120 commits) to
 * the floor; ln(1 + x) keeps 0 at 0, rises gently from 0, and gives normal months
 * clear relief (~40-65% height) while peaks still stand at the top.
 */
const scaleLevel = (value: number) => Math.log1p(Math.max(0, value))

/** Minimum top of the Y axis: a quiet year should not fill the whole hero */
const MIN_DOMAIN_LEVEL = scaleLevel(10)

export interface HeroRepo {
  name: string
  commits: number
  isPrivate: boolean
}

export interface HeroPoint {
  /** First day of the rolling range (YYYY-MM-DD, Madrid) */
  start: string
  /** Day this point belongs to: last day of the rolling range, inclusive */
  end: string
  /** Every commit of the range, private repos included */
  commits: number
  /** Smoothed activity around `end`, in commits per ROLLING_DAYS: what the curve draws */
  smoothed: number
  /** Repos worked on during the range (public and private), most commits first */
  repos: HeroRepo[]
  /** Repos created exactly on `end` (public and private) */
  newRepos: string[]
  /** Validated project websites from GitHub About, only on the creation day. */
  repoSites?: Record<string, string>
  /** Commits per repo made exactly on `end` */
  dayCommits: Record<string, number>
}

export interface ScaledHeroPoint extends HeroPoint {
  /** Compressed height used only for drawing */
  level: number
}

/**
 * Representación compacta de HeroPoint[] para serialización RSC en el HTML de `/`:
 * evita repetir 364 fechas, nombres de repositorios y objetos vacíos (~90 % menos bytes).
 */
export interface CompactHeroPoints {
  /** Primer `end` de la serie (YYYY-MM-DD); los siguientes avanzan día a día */
  s: string
  /** Catálogo único de repos: [nombre, privado (0 | 1)] */
  r: [string, 0 | 1][]
  /** Por día: [commits, smoothed×100, repos (0 = igual que el día anterior), dayCommits?, newRepos?, repoSites?] */
  d: [number, number, 0 | number[], number[]?, number[]?, Record<string, string>?][]
}

export function compactHeroPoints(points: HeroPoint[]): CompactHeroPoints {
  if (!points.length) return { s: '', r: [], d: [] }
  const catalog: [string, 0 | 1][] = []
  const indexOf = new Map<string, number>()
  const idFor = (name: string, isPrivate: boolean) => {
    const existing = indexOf.get(name)
    if (existing !== undefined) {
      if (isPrivate) catalog[existing][1] = 1
      return existing
    }
    const id = catalog.length
    indexOf.set(name, id)
    catalog.push([name, isPrivate ? 1 : 0])
    return id
  }

  let prevReposKey = ''
  const days: CompactHeroPoints['d'] = points.map((point) => {
    const flatRepos: number[] = []
    for (const repo of point.repos) flatRepos.push(idFor(repo.name, repo.isPrivate), repo.commits)
    const reposKey = flatRepos.join(',')
    const reposEntry: 0 | number[] = reposKey === prevReposKey && prevReposKey !== '' ? 0 : flatRepos
    prevReposKey = reposKey

    const flatDay: number[] = []
    for (const [name, count] of Object.entries(point.dayCommits)) flatDay.push(idFor(name, false), count)
    const newIds = point.newRepos.map((name) => idFor(name, false))

    const tuple: CompactHeroPoints['d'][number] = [point.commits, Math.round(point.smoothed * 100), reposEntry]
    if (flatDay.length || newIds.length || point.repoSites) tuple.push(flatDay)
    if (newIds.length || point.repoSites) tuple.push(newIds)
    if (point.repoSites) tuple.push(point.repoSites)
    return tuple
  })

  return { s: points[0].end, r: catalog, d: days }
}

export function expandHeroPoints(input: HeroPoint[] | CompactHeroPoints): HeroPoint[] {
  if (Array.isArray(input)) return input
  if (!input.d.length) return []
  const catalog = input.r
  let prevRepos: HeroRepo[] = []
  let end = input.s
  return input.d.map(([commits, smoothed100, reposEntry, flatDay, newIds, repoSites], i) => {
    if (i > 0) end = addDays(end, 1)
    let repos: HeroRepo[]
    if (reposEntry === 0) {
      repos = prevRepos
    } else {
      repos = []
      for (let j = 0; j < reposEntry.length; j += 2) {
        const [name, priv] = catalog[reposEntry[j]]
        repos.push({ name, commits: reposEntry[j + 1], isPrivate: priv === 1 })
      }
      prevRepos = repos
    }
    const dayCommits: Record<string, number> = {}
    if (flatDay) {
      for (let j = 0; j < flatDay.length; j += 2) dayCommits[catalog[flatDay[j]][0]] = flatDay[j + 1]
    }
    const newRepos = newIds ? newIds.map((id) => catalog[id][0]) : []
    return {
      start: addDays(end, -(ROLLING_DAYS - 1)),
      end,
      commits,
      smoothed: smoothed100 / 100,
      repos,
      newRepos,
      ...(repoSites ? { repoSites } : {}),
      dayCommits,
    }
  })
}

const dayOf = (iso: string) => madridDate(new Date(iso))

/** The last HERO_DAYS days, ending today (Madrid) */
export function heroWindow(now: Date = new Date()): DateWindow {
  const end = madridDate(now)
  return { start: addDays(end, -(HERO_DAYS - 1)), end }
}

/**
 * Commits needed to draw `window`: the first day also needs the ROLLING_DAYS - 1 days before it
 * (which also covers the SMOOTHING_RADIUS_DAYS the curve looks back, as long as it stays below 30)
 */
export function heroHistoryWindow(window: DateWindow): DateWindow {
  return { start: addDays(window.start, -(ROLLING_DAYS - 1)), end: window.end }
}

/**
 * One point per day of `window`. Each point sums the commits of the ROLLING_DAYS days
 * ending on it, carries a smoothed value for the curve and marks the repos created on
 * that exact day.
 */
export function buildDailyPoints(
  commits: Commit[],
  repoCreations: RepoCreation[],
  window: DateWindow
): HeroPoint[] {
  // Commits and repo creations grouped by Madrid day
  const commitsByDay = new Map<string, Commit[]>()
  for (const commit of commits) {
    const day = dayOf(commit.committedAt)
    commitsByDay.set(day, [...(commitsByDay.get(day) ?? []), commit])
  }

  const createdOn = new Map<string, string[]>()
  const sites = new Map<string, Record<string, string>>()
  for (const repo of repoCreations) {
    const day = dayOf(repo.createdAt)
    createdOn.set(day, [...(createdOn.get(day) ?? []), repo.repo])
    if (!repo.homepageUrl || !URL.canParse(repo.homepageUrl)) continue
    const site = new URL(repo.homepageUrl)
    if (['http:', 'https:'].includes(site.protocol) && !site.username && !site.password) {
      sites.set(day, { ...sites.get(day), [repo.repo]: site.href })
    }
  }

  const history = heroHistoryWindow(window)
  const kernel = Array.from({ length: SMOOTHING_RADIUS_DAYS * 2 + 1 }, (_, i) => {
    const offset = i - SMOOTHING_RADIUS_DAYS
    return Math.exp(-(offset * offset) / (2 * SMOOTHING_SIGMA_DAYS * SMOOTHING_SIGMA_DAYS))
  })

  /**
   * Gaussian-weighted daily rate around `day`, scaled to ROLLING_DAYS. Days outside the known
   * history (the future, mainly) are skipped and the weights renormalised, so the last days
   * are not dragged towards zero.
   */
  const smoothedAround = (day: string) => {
    let weighted = 0
    let weights = 0
    kernel.forEach((weight, i) => {
      const other = addDays(day, i - SMOOTHING_RADIUS_DAYS)
      if (other < history.start || other > history.end) return
      weighted += weight * (commitsByDay.get(other)?.length ?? 0)
      weights += weight
    })
    return weights > 0 ? (weighted / weights) * ROLLING_DAYS : 0
  }

  const points: HeroPoint[] = []
  for (let end = window.start; end <= window.end; end = addDays(end, 1)) {
    const start = addDays(end, -(ROLLING_DAYS - 1))
    const repoCounts = new Map<string, HeroRepo>()
    let total = 0

    for (let day = start; day <= end; day = addDays(day, 1)) {
      for (const commit of commitsByDay.get(day) ?? []) {
        const repo = repoCounts.get(commit.repo) ?? { name: commit.repo, commits: 0, isPrivate: commit.isPrivate }
        repo.commits++
        repoCounts.set(commit.repo, repo)
        total++
      }
    }

    points.push({
      start,
      end,
      commits: total,
      smoothed: smoothedAround(end),
      repos: [...repoCounts.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name)),
      newRepos: createdOn.get(end) ?? [],
      repoSites: sites.get(end),
      dayCommits: Object.fromEntries(
        [...new Set((commitsByDay.get(end) ?? []).map((commit) => commit.repo))].map((repo) => [
          repo,
          (commitsByDay.get(end) ?? []).filter((commit) => commit.repo === repo).length,
        ])
      ),
    })
  }
  return points
}

export interface RepoActivity {
  /** Commits of the repos across all points */
  total: number
  /** Days with at least one commit in the repos */
  activeDays: number
  /** Days (`end`) to light up: every commit day plus HIGHLIGHT_RADIUS_DAYS around it */
  highlighted: Set<string>
  /** Commits per consecutive 7-day block starting at the first point (last block may be shorter) */
  weekly: number[]
}

/** Where and how much the given repos were worked on, for the hover highlight */
export function repoActivity(points: HeroPoint[], repos: string[]): RepoActivity {
  let total = 0
  let activeDays = 0
  const highlighted = new Set<string>()
  const weekly = Array.from({ length: Math.ceil(points.length / 7) }, () => 0)

  points.forEach((point, index) => {
    const commits = repos.reduce((sum, repo) => sum + (point.dayCommits[repo] ?? 0), 0)
    if (commits === 0) return
    total += commits
    activeDays++
    weekly[Math.floor(index / 7)] += commits
    const from = Math.max(0, index - HIGHLIGHT_RADIUS_DAYS)
    const to = Math.min(points.length - 1, index + HIGHLIGHT_RADIUS_DAYS)
    for (let i = from; i <= to; i++) highlighted.add(points[i].end)
  })

  return { total, activeDays, highlighted, weekly }
}

/**
 * Adds a drawing height to each point from its smoothed activity. A logarithmic scale
 * (`ln(1 + x)`) compresses extreme peaks (e.g. 2000 vs 25 commits: ~2.4x instead of 80x)
 * so quieter months remain legible alongside intense sprints, keeps 0 at 0 and rises
 * gently from it. Raw commit counts stay untouched.
 */
export function scaleActivity(points: HeroPoint[]): ScaledHeroPoint[] {
  return points.map((point) => ({ ...point, level: scaleLevel(point.smoothed) }))
}

/** Fixed top of the Y axis: highest level plus headroom, with a floor for quiet years */
export function yDomainMax(levels: number[]): number {
  return Math.max(MIN_DOMAIN_LEVEL, ...levels) * HEADROOM
}
