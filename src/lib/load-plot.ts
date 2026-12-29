import { notFound } from 'next/navigation'
import { getPublishedProjectBySlug, getRecentPublishedProjects } from '@/lib/project-queries'
import { isPrivateRepo } from '@/lib/github/repo-visibility'
import { MAX_STOPS } from '@/lib/journey-stops'
import { plotTheme } from '@/lib/project-plot'

/** Todo lo que necesita PlotPage; 404 si el proyecto no está publicado */
export async function loadPlot(params: Promise<{ slug: string }>) {
  const { slug } = await params
  const [project, recent] = await Promise.all([getPublishedProjectBySlug(slug), getRecentPublishedProjects(MAX_STOPS)])
  if (!project) notFound()
  const isPrivate = project.repoUrl ? await isPrivateRepo(project) : true
  return { project, showRepo: !isPrivate, theme: plotTheme(project, recent) }
}
