import { isProjectOfRepo } from '@/lib/project-repos'
import { getActivityRepositories } from './queries'

/**
 * Si el código de un proyecto es privado y su enlace no se debe enseñar. Se pregunta a GitHub en vez de
 * guardarlo en la ficha, porque un repositorio puede cambiar de público a privado en cualquier momento.
 * Ante la duda (GitHub no responde o el repositorio ya no está), un proyecto enlazado cuenta como privado.
 */
export async function isPrivateRepo(project: { repoId: string | null; repoUrl: string | null }): Promise<boolean> {
  if (!project.repoId && !project.repoUrl) return false
  try {
    const repo = (await getActivityRepositories()).find((candidate) =>
      isProjectOfRepo(project, candidate) && (!project.repoUrl || isProjectOfRepo({ ...project, repoId: null }, candidate)))
    return repo?.isPrivate !== false
  } catch {
    return true
  }
}
