import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getPublishedProjectBySlug } from '@/lib/project-queries'
import { getObject } from '@/lib/r2'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const project = await getPublishedProjectBySlug(slug)
  if (!project) return new Response(null, { status: 404 })

  if (project.coverKey) {
    try {
      const { body } = await getObject(project.coverKey)
      const jpeg = await sharp(await new Response(body).arrayBuffer())
        .autoOrient()
        .resize(1200, 630, { fit: 'contain', background: '#081717' })
        .flatten({ background: '#081717' })
        .jpeg({ quality: 87, mozjpeg: true })
        .toBuffer()
      return new Response(new Uint8Array(jpeg), {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=300, s-maxage=86400',
        },
      })
    } catch (error) {
      console.error('[social] No se pudo preparar la portada', slug, error)
    }
  }

  const fallback = await readFile(join(process.cwd(), 'public/portfolio-social.jpg'))
  return new Response(new Uint8Array(fallback), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' },
  })
}
