import { getPublishedProjectBySlug } from '@/lib/project-queries'
import { eq } from 'drizzle-orm'
import { getAdminUser } from '@/lib/auth'
import { db } from '@/lib/db'
import { projects } from '@/lib/schema'
import { getObject } from '@/lib/r2'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params
  let project = await getPublishedProjectBySlug(slug)
  const published = Boolean(project)
  if (!project && await getAdminUser()) {
    project = await db.query.projects.findFirst({ where: eq(projects.slug, slug), with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } } })
  }
  const video = project?.images.find((item) => item.kind === 'video' && String(item.id) === id)
  if (!video) return new Response(null, { status: 404 })

  const range = request.headers.get('range')
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return new Response(null, { status: 416 })
  try {
    const file = await getObject(video.key, range ?? undefined)
    if (file.contentType !== 'video/mp4' && file.contentType !== 'video/webm') {
      await file.body.cancel()
      return new Response(null, { status: 404 })
    }
    const headers = new Headers({
      'Content-Type': file.contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': published ? 'public, max-age=3600, s-maxage=86400' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    if (file.contentLength != null) headers.set('Content-Length', String(file.contentLength))
    if (file.contentRange) headers.set('Content-Range', file.contentRange)
    return new Response(file.body, { headers, status: file.contentRange ? 206 : 200 })
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode
    return new Response(null, { status: status === 416 ? 416 : 404 })
  }
}
