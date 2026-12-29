import { createHash } from 'node:crypto'
import { notFound } from 'next/navigation'
import { getPublishedProjectBySlug } from './project-queries'
import { introduction } from './project-editor'
import { publicCopy } from './public-project'
import { socialMetadata } from './social-metadata'

export async function projectMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const project = await getPublishedProjectBySlug(slug)
  if (!project) notFound()
  const name = publicCopy(project.title, 80) || 'Proyecto'
  const path = `/proyectos/${encodeURIComponent(slug)}`
  const version = project.coverKey && createHash('sha256').update(project.coverKey).digest('hex').slice(0, 12)
  return socialMetadata(
    `${name} · Sebastián Contreras`,
    publicCopy(introduction(project), 160) || `Descubre ${name} en mi portfolio de desarrollo de software.`,
    path,
    version ? `/api/social/${encodeURIComponent(slug)}?v=2-${version}` : undefined,
  )
}
