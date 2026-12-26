import { notFound } from 'next/navigation'
import { getPublishedProjectBySlug, getRecentPublishedProjects } from '@/app/actions/projects'
import { isPrivateRepo } from '@/lib/github/repo-visibility'
import { MAX_STOPS } from '@/lib/journey-stops'
import { pictureShape } from '@/lib/picture-shape'
import { plotTheme } from '@/lib/project-plot'

/** Todo lo que necesita PlotPage; 404 si el proyecto no está publicado */
export async function loadPlot(params: Promise<{ slug: string }>) {
  const { slug } = await params
  const [project, recent] = await Promise.all([getPublishedProjectBySlug(slug), getRecentPublishedProjects(MAX_STOPS)])
  if (!project) notFound()
  const [isPrivate, shapes] = await Promise.all([
    project.repoUrl ? isPrivateRepo(project) : true,
    Promise.all(project.images.map(async ({ url }) => [url, await pictureShape(url)] as const)),
  ])
  return { project, showRepo: !isPrivate, shapes: Object.fromEntries(shapes), theme: plotTheme(project, recent) }
}
