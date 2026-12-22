// Server-only. GitHub GraphQL queries for the admin dashboard and the public hero graph.
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { GITHUB_CACHE_TAG, getViewer, GITHUB_OWNER, githubGraphql } from './client'
import { addDays, getRangeWindows } from './range'
import type {
  ActivityData,
  Commit,
  DateWindow,
  PullRequest,
  PullRequestState,
  RangeKey,
  RangeWindows,
  RepoCreation,
  ReposData,
} from './types'

const ACTIVITY_REPOS_QUERY = `
  query ActivityRepos($login: String!) {
    user(login: $login) {
      repositories(first: 100, ownerAffiliations: OWNER) {
        nodes {
          id
          homepageUrl
          name
          url
          isPrivate
          createdAt
          pushedAt
          defaultBranchRef { name }
          releases(first: 10, orderBy: { field: CREATED_AT, direction: DESC }) {
            nodes { name tagName url publishedAt }
          }
        }
      }
    }
  }
`

const REPO_HISTORY_QUERY = `
  query RepoHistory($owner: String!, $name: String!, $since: GitTimestamp!, $author: ID!, $after: String) {
    repository(owner: $owner, name: $name) {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, since: $since, author: { id: $author }, after: $after) {
              pageInfo { hasNextPage endCursor }
              nodes { oid committedDate messageHeadline url additions deletions }
            }
          }
        }
      }
    }
  }
`

// Sin additions/deletions para páginas 2..N y gráfica pública: evita que GitHub calcule
// miles de git diffs que nunca pueden entrar en el feed de los 50 eventos más recientes.
const REPO_HISTORY_LIGHT_QUERY = `
  query RepoHistory($owner: String!, $name: String!, $since: GitTimestamp!, $author: ID!, $after: String) {
    repository(owner: $owner, name: $name) {
      defaultBranchRef {
        target {
          ... on Commit {
            history(first: 100, since: $since, author: { id: $author }, after: $after) {
              pageInfo { hasNextPage endCursor }
              nodes { oid committedDate messageHeadline url }
            }
          }
        }
      }
    }
  }
`

const PULL_REQUESTS_QUERY = `
  query PullRequests($q: String!, $after: String) {
    search(query: $q, type: ISSUE, first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        ... on PullRequest {
          number
          title
          url
          state
          isDraft
          createdAt
          mergedAt
          closedAt
          repository { name isPrivate }
        }
      }
    }
  }
`

const REPOS_OVERVIEW_QUERY = `
  query ReposOverview($login: String!) {
    user(login: $login) {
      repositories(first: 100, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) {
        nodes {
          name
          description
          url
          isPrivate
          pushedAt
          stargazerCount
          forkCount
          primaryLanguage { name }
          issues(states: OPEN) { totalCount }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges { size node { name } }
          }
          defaultBranchRef { target { ... on Commit { history { totalCount } } } }
        }
      }
    }
  }
`

interface ActivityRepoNode {
  homepageUrl: string | null
  id: string
  name: string
  url: string
  isPrivate: boolean
  createdAt: string
  pushedAt?: string | null
  defaultBranchRef: { name: string } | null
  releases: { nodes: { name: string | null; tagName: string; url: string; publishedAt: string | null }[] }
}

interface HistoryNode {
  oid: string
  committedDate: string
  messageHeadline: string
  url: string
  additions?: number
  deletions?: number
}

interface RepoHistoryResponse {
  repository: {
    defaultBranchRef: {
      target: {
        history?: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: HistoryNode[] }
      } | null
    } | null
  } | null
}

interface PullRequestNode {
  number?: number
  title: string
  url: string
  state: PullRequestState
  isDraft: boolean
  createdAt: string
  mergedAt: string | null
  closedAt: string | null
  repository: { name: string; isPrivate: boolean }
}

interface RepoOverviewNode {
  name: string
  description: string | null
  url: string
  isPrivate: boolean
  pushedAt: string | null
  stargazerCount: number
  forkCount: number
  primaryLanguage: { name: string } | null
  issues: { totalCount: number }
  languages: { edges: { size: number; node: { name: string } }[] }
  defaultBranchRef: { target: { history?: { totalCount: number } } | null } | null
}

/** The public hero is not time-critical: one refresh per hour keeps GitHub calls low */
const HERO_REVALIDATE_SECONDS = 3600

const oldest = (dates: string[]) => dates.reduce((min, date) => (date < min ? date : min))

/** Walks every page of a repository's default-branch history; `revalidate` defaults to the client's */
async function fetchRepoHistory(
  repo: ActivityRepoNode,
  since: string,
  authorId: string,
  revalidate?: number,
  includeFirstPageDiffs: boolean = true
): Promise<{ commits: Commit[]; fetchedAt: string[] }> {
  const commits: Commit[] = []
  const fetchedAt: string[] = []
  const branch = repo.defaultBranchRef?.name ?? ''
  let after: string | null = null

  do {
    // Solo la primera página (los 100 commits más recientes del repo) puede llegar al feed (top 50);
    // omitir additions/deletions en páginas 2..N ahorra casi la mitad del tiempo de GraphQL.
    const query = includeFirstPageDiffs && after === null ? REPO_HISTORY_QUERY : REPO_HISTORY_LIGHT_QUERY
    const result: { data: RepoHistoryResponse; fetchedAt: string } = await githubGraphql<RepoHistoryResponse>(
      query,
      { owner: GITHUB_OWNER, name: repo.name, since, author: authorId, after },
      revalidate
    )
    fetchedAt.push(result.fetchedAt)

    const history = result.data.repository?.defaultBranchRef?.target?.history
    if (!history) break

    for (const node of history.nodes) {
      commits.push({
        oid: node.oid,
        repo: repo.name,
        isPrivate: repo.isPrivate,
        branch,
        committedAt: node.committedDate,
        message: node.messageHeadline,
        url: node.url,
        additions: node.additions ?? 0,
        deletions: node.deletions ?? 0,
      })
    }
    after = history.pageInfo.hasNextPage ? history.pageInfo.endCursor : null
  } while (after)

  return { commits, fetchedAt }
}

async function fetchPullRequests(login: string, start: string, revalidate?: number) {
  interface Page {
    search: {
      nodes: PullRequestNode[]
      pageInfo: { hasNextPage: boolean; endCursor: string | null }
    }
  }
  const q = `author:${login} is:pr updated:>=${start}`
  const nodes: PullRequestNode[] = []
  let after: string | null = null
  let fetchedAt = ''
  do {
    const page: { data: Page; fetchedAt: string } = await githubGraphql<Page>(
      PULL_REQUESTS_QUERY, after ? { q, after } : { q }, revalidate
    )
    fetchedAt ||= page.fetchedAt
    const { search } = page.data
    nodes.push(...search.nodes)
    after = search.pageInfo?.hasNextPage ? search.pageInfo.endCursor : null
  } while (after)
  return { pullRequests: mapPullRequests(nodes), fetchedAt }
}

function mapPullRequests(nodes: PullRequestNode[]): PullRequest[] {
  return nodes
    .filter((node): node is PullRequestNode & { number: number } => typeof node.number === 'number')
    .map((node) => ({
      number: node.number,
      title: node.title,
      url: node.url,
      state: node.state,
      isDraft: node.isDraft,
      repo: node.repository.name,
      isPrivate: node.repository.isPrivate,
      createdAt: node.createdAt,
      mergedAt: node.mergedAt,
      closedAt: node.closedAt,
    }))
}

function mapReleases(repos: ActivityRepoNode[]) {
  return repos.flatMap((repo) =>
    repo.releases.nodes
      .filter((release): release is typeof release & { publishedAt: string } => Boolean(release.publishedAt))
      .map((release) => ({
        repo: repo.name,
        isPrivate: repo.isPrivate,
        name: release.name ?? '',
        tagName: release.tagName,
        url: release.url,
        publishedAt: release.publishedAt,
      }))
  )
}

function mapRepoCreations(repos: ActivityRepoNode[]): RepoCreation[] {
  return repos.map((repo) => ({
    repo: repo.name,
    isPrivate: repo.isPrivate,
    url: repo.url,
    createdAt: repo.createdAt,
  }))
}

/** Everything the activity section needs for a range; fails as a whole if any request fails */
export async function fetchActivityData(windows: RangeWindows, revalidate?: number): Promise<ActivityData> {
  const [viewer, reposResult] = await Promise.all([
    getViewer(),
    githubGraphql<{ user: { repositories: { nodes: ActivityRepoNode[] } } }>(
      ACTIVITY_REPOS_QUERY,
      { login: GITHUB_OWNER },
      revalidate
    ),
  ])
  const repos = reposResult.data.user.repositories.nodes

  // Saltamos repos sin push desde `windows.since`: ahorra consultas GraphQL en caché fría
  const activeRepos = repos.filter(
    (repo) => repo.defaultBranchRef && (!repo.pushedAt || repo.pushedAt >= windows.since)
  )

  const [histories, pullRequestsResult] = await Promise.all([
    Promise.all(
      activeRepos.map((repo) => fetchRepoHistory(repo, windows.since, viewer.id, revalidate))
    ),
    fetchPullRequests(viewer.login, windows.previous.start, revalidate),
  ])

  return {
    commits: histories.flatMap((history) => history.commits),
    pullRequests: pullRequestsResult.pullRequests,
    releases: mapReleases(repos),
    repoCreations: mapRepoCreations(repos),
    totalRepos: repos.length,
    fetchedAt: oldest([
      reposResult.fetchedAt,
      pullRequestsResult.fetchedAt,
      ...histories.flatMap((history) => history.fetchedAt),
    ]),
  }
}

/** Margen de solape (24 h) al sincronizar commits incrementales para cubrir desfases de reloj o force-push */
const INCREMENTAL_OVERLAP_MS = 24 * 60 * 60 * 1000

/**
 * Sincronización incremental sobre un snapshot previo: solo consulta el historial de los
 * repositorios con `pushedAt` posterior al cursor, evitando repaginar miles de commits antiguos.
 */
export async function fetchActivityDataIncremental(
  existing: ActivityData,
  windows: RangeWindows,
  revalidate: number = 0
): Promise<ActivityData> {
  const existingMs = Date.parse(existing.fetchedAt)
  if (!Number.isFinite(existingMs)) {
    return fetchActivityData(windows, revalidate)
  }

  const overlapIso = new Date(existingMs - INCREMENTAL_OVERLAP_MS).toISOString()
  const incrementalSince = overlapIso > windows.since ? overlapIso : windows.since

  const [viewer, reposResult] = await Promise.all([
    getViewer(),
    githubGraphql<{ user: { repositories: { nodes: ActivityRepoNode[] } } }>(
      ACTIVITY_REPOS_QUERY,
      { login: GITHUB_OWNER },
      revalidate
    ),
  ])
  const repos = reposResult.data.user.repositories.nodes
  const currentRepoNames = new Set(repos.map((repo) => repo.name))

  const touchedRepos = repos.filter(
    (repo) => repo.defaultBranchRef && (!repo.pushedAt || repo.pushedAt >= incrementalSince)
  )

  const [histories, pullRequestsResult] = await Promise.all([
    Promise.all(
      touchedRepos.map((repo) => fetchRepoHistory(repo, incrementalSince, viewer.id, revalidate))
    ),
    fetchPullRequests(viewer.login, windows.previous.start, revalidate),
  ])

  // Fusiona commits previos vigentes dentro de la ventana con los nuevos, deduplicando por repo+oid
  const commitsByKey = new Map<string, Commit>()
  for (const commit of existing.commits) {
    if (commit.committedAt >= windows.since && currentRepoNames.has(commit.repo)) {
      commitsByKey.set(`${commit.repo}:${commit.oid}`, commit)
    }
  }
  for (const commit of histories.flatMap((history) => history.commits)) {
    if (commit.committedAt >= windows.since) {
      commitsByKey.set(`${commit.repo}:${commit.oid}`, commit)
    }
  }

  return {
    commits: [...commitsByKey.values()],
    pullRequests: pullRequestsResult.pullRequests,
    releases: mapReleases(repos),
    repoCreations: mapRepoCreations(repos),
    totalRepos: repos.length,
    fetchedAt: new Date().toISOString(),
  }
}

// The selector and the public graph use the same GitHub IDs, even after a rename.
export async function fetchActivityRepositories() {
  const { data } = await githubGraphql<{ user: { repositories: { nodes: ActivityRepoNode[] } } }>(
    ACTIVITY_REPOS_QUERY,
    { login: GITHUB_OWNER },
    HERO_REVALIDATE_SECONDS
  )
  return data.user.repositories.nodes
}

export async function fetchHeroCommits(
  window: DateWindow,
  selectedIds: string[]
): Promise<{ commits: Commit[]; repoCreations: RepoCreation[] }> {
  const [viewer, available] = await Promise.all([getViewer(), fetchActivityRepositories()])
  const selected = new Set(selectedIds)
  const repos = available.filter((repo) => selected.has(repo.id))
  // One extra day: Madrid is ahead of UTC (same reasoning as getRangeWindows)
  const since = `${addDays(window.start, -1)}T00:00:00Z`

  const histories = await Promise.all(
    repos
      .filter((repo) => repo.defaultBranchRef && (!repo.pushedAt || repo.pushedAt >= since))
      .map((repo) => fetchRepoHistory(repo, since, viewer.id, HERO_REVALIDATE_SECONDS, false))
  )

  return {
    commits: histories.flatMap((history) => history.commits),
    repoCreations: repos.map((repo) => ({
      repo: repo.name,
      isPrivate: repo.isPrivate,
      url: repo.url,
      homepageUrl: repo.homepageUrl,
      createdAt: repo.createdAt,
    })),
  }
}

/** Range-independent repository metadata and language sizes */
export async function fetchReposData(revalidate?: number): Promise<ReposData> {
  const { data, fetchedAt } = await githubGraphql<{ user: { repositories: { nodes: RepoOverviewNode[] } } }>(
    REPOS_OVERVIEW_QUERY,
    { login: GITHUB_OWNER },
    revalidate
  )
  const nodes = data.user.repositories.nodes

  const bytesByLanguage = new Map<string, number>()
  for (const node of nodes) {
    for (const edge of node.languages.edges) {
      bytesByLanguage.set(edge.node.name, (bytesByLanguage.get(edge.node.name) ?? 0) + edge.size)
    }
  }
  const totalBytes = [...bytesByLanguage.values()].reduce((sum, bytes) => sum + bytes, 0)

  return {
    repos: nodes.map((node) => ({
      name: node.name,
      description: node.description,
      url: node.url,
      isPrivate: node.isPrivate,
      primaryLanguage: node.primaryLanguage?.name ?? null,
      stars: node.stargazerCount,
      forks: node.forkCount,
      openIssues: node.issues.totalCount,
      pushedAt: node.pushedAt,
      totalCommits: node.defaultBranchRef?.target?.history?.totalCount ?? 0,
    })),
    languages:
      totalBytes === 0
        ? []
        : [...bytesByLanguage.entries()]
            .map(([name, bytes]) => ({ name, bytes, share: bytes / totalBytes }))
            .sort((a, b) => b.bytes - a.bytes),
    fetchedAt,
  }
}

// Keyed by the date windows as well as the range. Manual refresh expires all caches.
const cachedActivity = unstable_cache(fetchActivityData, ['github-activity', GITHUB_OWNER], {
  revalidate: 300,
  tags: [GITHUB_CACHE_TAG],
})

const cachedRepos = unstable_cache(fetchReposData, ['github-repos', GITHUB_OWNER], {
  revalidate: 300,
  tags: [GITHUB_CACHE_TAG],
})

const cachedActivityRepos = unstable_cache(fetchActivityRepositories, ['github-activity-repos', GITHUB_OWNER], {
  revalidate: HERO_REVALIDATE_SECONDS,
  tags: [GITHUB_CACHE_TAG],
})

/** Deduplicated per request: the filter row and the sections share one fetch */
export const getActivityData = cache(async (range: RangeKey) => {
  const windows = getRangeWindows(range)
  return { data: await cachedActivity(windows), windows }
})

export const getReposData = cache(() => cachedRepos())

export const getActivityRepositories = cache(() => cachedActivityRepos())
