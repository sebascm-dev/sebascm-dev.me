import { cache } from 'react'
import { GITHUB_CACHE_TAG, GITHUB_OWNER, githubGraphql } from './client'
import { settle } from './settle'

interface Ticket {
  title: string
  number: number
  url: string
}
interface Connection<T> {
  nodes: T[]
  totalCount: number
}
export interface Project {
  name: string
  url: string
  defaultBranchRef: { name: string } | null
  issues: Connection<Ticket>
  pullRequests: Connection<Ticket & { isDraft: boolean }>
}
interface Review extends Ticket {
  repository: { nameWithOwner: string }
}

const projectsQuery = `
  query Projects($login: String!) {
    user(login: $login) {
      repositories(first: 100, ownerAffiliations: OWNER, orderBy: {field: PUSHED_AT, direction: DESC}) {
        nodes {
          name url defaultBranchRef { name }
          issues(first: 8, states: OPEN, orderBy: {field: UPDATED_AT, direction: DESC}) {
            totalCount nodes { title number url }
          }
          pullRequests(first: 8, states: OPEN, orderBy: {field: UPDATED_AT, direction: DESC}) {
            totalCount nodes { title number url isDraft }
          }
        }
      }
    }
  }
`

export const getProjects = cache(async () => {
  const { data } = await githubGraphql<{ user: { repositories: { nodes: Project[] } } }>(
    projectsQuery, { login: GITHUB_OWNER }
  )
  return data.user.repositories.nodes
})

export async function getReviews() {
  const { data } = await githubGraphql<{ search: { nodes: Review[]; issueCount: number } }>(`
    query Reviews {
      search(type: ISSUE, first: 8, query: "is:pr is:open review-requested:@me") {
        issueCount
        nodes { ... on PullRequest { title number url repository { nameWithOwner } } }
      }
    }
  `)
  return data.search
}

interface Branch {
  name: string
  target: { messageHeadline: string; committedDate: string; url: string }
}

export async function getBranches(name: string) {
  const { data } = await githubGraphql<{ repository: { refs: Connection<Branch> } }>(`
    query Branches($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) {
        refs(refPrefix: "refs/heads/", first: 30, orderBy: {field: TAG_COMMIT_DATE, direction: DESC}) {
          totalCount
          nodes { name target { ... on Commit { messageHeadline committedDate url } } }
        }
      }
    }
  `, { owner: GITHUB_OWNER, name })
  return data.repository.refs
}

interface Run {
  workflow_id: number
  name: string
  html_url: string
  status: string
  conclusion: string | null
  created_at: string
}

export function latestRuns(runs: Run[]) {
  const latest = new Map<number, Run>()
  for (const run of runs) {
    const previous = latest.get(run.workflow_id)
    if (!previous || run.created_at > previous.created_at) latest.set(run.workflow_id, run)
  }
  return [...latest.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export function runState(run: Run) {
  if (run.status !== 'completed') return 'En curso'
  if (run.conclusion === 'success') return 'Correcta'
  if (run.conclusion === 'cancelled') return 'Cancelada'
  if (run.conclusion === 'skipped' || run.conclusion === 'neutral') return 'Omitida'
  return 'Fallida'
}

// Only summaries cross the server boundary. A missing Actions permission is not a green build.
export async function getRuns(project: Project) {
  if (!project.defaultBranchRef) return []
  if (!process.env.GITHUB_TOKEN) throw new Error('GitHub unavailable')
  const params = new URLSearchParams({ branch: project.defaultBranchRef.name, per_page: '30' })
  const response = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${encodeURIComponent(project.name)}/actions/runs?${params}`,
    {
      headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
      next: { revalidate: 300, tags: [GITHUB_CACHE_TAG] },
      signal: AbortSignal.timeout(8000),
    }
  )
  if (!response.ok) throw new Error(`Actions: ${response.status}`)
  const body: { workflow_runs: Run[] } = await response.json()
  return latestRuns(body.workflow_runs)
}

export async function getChecks(projects: Project[]) {
  // Bound requests on the overview. Each project's detail always includes its own workflows.
  return Promise.all(projects.slice(0, 12).map(async (project) => ({
    name: project.name, runs: await settle(getRuns(project)),
  })))
}
