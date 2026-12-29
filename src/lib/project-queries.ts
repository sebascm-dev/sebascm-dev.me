import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { eq, desc, and, isNull, ne, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { projects } from '@/lib/schema'
import { siteRepoId } from '@/lib/site'

const PROJECTS_CACHE_TAG = 'projects'
const readRecentPublishedProjects = cache(
  unstable_cache(
    async (limit: number) =>
      db
        .select()
        .from(projects)
        .where(and(eq(projects.published, true), or(isNull(projects.repoId), ne(projects.repoId, siteRepoId))))
        .orderBy(desc(projects.createdAt))
        .limit(limit),
    ['projects-recent-published'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] },
  ),
)

const readPublishedProjectBySlug = cache(
  unstable_cache(
    async (slug: string) =>
      db.query.projects.findFirst({
        where: and(eq(projects.slug, slug), eq(projects.published, true)),
        with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } },
      }),
    ['project-by-slug'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] },
  ),
)

/** Últimos N proyectos publicados, para la home (sin este mismo portfolio) */
export async function getRecentPublishedProjects(limit = 3) {
  return readRecentPublishedProjects(limit)
}

/** Proyecto publicado por slug, con sus imágenes — para la página de detalle */
export async function getPublishedProjectBySlug(slug: string) {
  return readPublishedProjectBySlug(slug)
}
