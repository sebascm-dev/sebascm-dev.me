// Une los repositorios de GitHub con las fichas del panel: un repositorio, un proyecto.

/** Lo que el panel necesita saber de un repositorio */
export interface ProjectRepo {
  id: string
  name: string
  url: string
  isPrivate: boolean
}

interface RepoProject {
  repoId: string | null
  repoUrl: string | null
  published: boolean | null
}

export interface ProjectEntry<P> {
  key: string
  /** Sin repositorio: ficha creada a mano, o repositorio que ya no está en la cuenta */
  repo?: ProjectRepo
  /** Sin ficha: repositorio que nunca se ha mostrado */
  project?: P
}

const sameUrl = (a: string, b: string) => {
  const plain = (url: string) => url.trim().toLowerCase().replace(/(\.git)?\/*$/, '')
  return plain(a) === plain(b)
}

/** Manda el ID, que sobrevive a los cambios de nombre; la URL solo enlaza fichas creadas a mano */
export function isProjectOfRepo(project: Omit<RepoProject, 'published'>, repo: Pick<ProjectRepo, 'id' | 'url'>): boolean {
  if (project.repoId) return project.repoId === repo.id
  return Boolean(project.repoUrl && sameUrl(project.repoUrl, repo.url))
}

/** Todos los repositorios y todas las fichas en una sola lista: primero lo que se ve en la web */
export function mergeProjectRepos<P extends RepoProject & { id: number }>(repos: ProjectRepo[], projects: P[]): ProjectEntry<P>[] {
  const pending = new Set(projects)
  const entries: ProjectEntry<P>[] = repos.map((repo) => {
    const project = projects.find((candidate) => pending.has(candidate) && isProjectOfRepo(candidate, repo))
    if (project) pending.delete(project)
    return { key: repo.id, repo, project }
  })
  for (const project of pending) entries.push({ key: `project-${project.id}`, project })

  // `sort` es estable: dentro de cada grupo se respeta el orden recibido
  const rank = ({ project }: ProjectEntry<P>) => (project?.published ? 0 : project ? 1 : 2)
  return entries.sort((a, b) => rank(a) - rank(b))
}
