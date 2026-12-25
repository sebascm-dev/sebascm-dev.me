import { requireAdmin } from '@/lib/auth'
import { listProjects } from '@/app/actions/projects'
import { getActivityRepositories } from '@/lib/github/queries'
import { mergeProjectRepos } from '@/lib/project-repos'
import { ProjectsList } from './_components/ProjectsList'

export default async function ProjectsPage() {
  await requireAdmin()
  const [projects, repos] = await Promise.all([
    listProjects(),
    getActivityRepositories()
      .then((nodes) => nodes
        .map(({ id, name, url, isPrivate }) => ({ id, name, url, isPrivate }))
        .sort((a, b) => a.name.localeCompare(b.name)))
      .catch(() => null),
  ])

  return (
    <div>
      <h1 className="sr-only">Proyectos</h1>
      <ProjectsList entries={mergeProjectRepos(repos ?? [], projects)} githubFailed={repos === null} />
    </div>
  )
}
