'use server'

import { randomUUID } from 'node:crypto'
import { cache } from 'react'
import { revalidatePath, unstable_cache, updateTag } from 'next/cache'
import { eq, desc, and, inArray, isNotNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { projects, projectImages } from '@/lib/schema'
import { uploadFile, deleteFile, deleteFiles, joinVideoParts, headObject } from '@/lib/r2'
import { getAdminUser } from '@/lib/auth'
import { parseGithubUrl } from '@/lib/github/client'
import { getActivityRepositories } from '@/lib/github/queries'
import { parseEdition, badMedia } from '@/lib/project-editor'
import { publicProjectLink } from '@/lib/public-project'
import { findLeaks } from '@/lib/ai/privacy'
import sharp from 'sharp'
import { acceptsProjectVideo, MAX_PROXIED_VIDEO_BYTES, projectVideoKey, videoExtension } from '@/lib/project-video'
import { isProjectOfRepo } from '@/lib/project-repos'

export type ProjectActionResult = {
  success: boolean
  error?: string
  id?: number
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Un ítem por línea — usado para highlights y features en el formulario */
function linesToArray(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

// --- Lecturas (caché selectiva invalidada al instante con updateTag al guardar/borrar) ---

const PROJECTS_CACHE_TAG = 'projects'

const readProjectsList = cache(
  unstable_cache(async () => db.select().from(projects).orderBy(desc(projects.createdAt)), ['projects-list'], {
    revalidate: 300,
    tags: [PROJECTS_CACHE_TAG],
  }),
)

const readProjectWithImages = cache(
  unstable_cache(
    async (id: number) =>
      db.query.projects.findFirst({
        where: eq(projects.id, id),
        with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } },
      }),
    ['project-by-id'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] },
  ),
)

const readPublishedProjectSlugs = cache(
  unstable_cache(
    async () => db.select({ slug: projects.slug }).from(projects).where(eq(projects.published, true)),
    ['projects-published-slugs'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] },
  ),
)

const readPublishedRepoIds = cache(
  unstable_cache(
    async () => {
      const rows = await db
        .select({ repoId: projects.repoId })
        .from(projects)
        .where(and(eq(projects.published, true), isNotNull(projects.repoId)))
        .orderBy(projects.repoId)
      return rows.map((row) => row.repoId!)
    },
    ['projects-published-repo-ids'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] },
  ),
)

export async function listProjects() {
  if (!(await getAdminUser())) throw new Error('No autorizado.')
  return readProjectsList()
}

export async function getProjectWithImages(id: number) {
  if (!(await getAdminUser())) return undefined
  return readProjectWithImages(id)
}

/** Repositorios de los proyectos publicados: los que salen en la gráfica de la portada */
export async function getPublishedRepoIds() {
  return readPublishedRepoIds()
}

/** Slugs de proyectos publicados — usado por generateStaticParams para prerrender */
export async function getPublishedProjectSlugs() {
  return readPublishedProjectSlugs()
}

// --- Escrituras ---

/** La ficha se guarda dos veces: suelta y como se abre desde el Hero */
function revalidateProjectPage(slug: string) {
  revalidatePath(`/proyectos/${slug}`)
  revalidatePath('/(portfolio)/@plot/(.)proyectos/[slug]', 'page')
}

/** Refresca todo lo que depende de los proyectos: panel, portada, gráfica y ficha pública */
function revalidateProjects(slug: string) {
  updateTag(PROJECTS_CACHE_TAG)
  revalidatePath('/admin/projects')
  revalidatePath('/api/github/activity')
  revalidatePath('/')
  revalidateProjectPage(slug)
}

/** Solo las fichas ya revisadas pueden volver a mostrarse desde la lista. */
export async function setRepoVisible(repoId: string, visible: boolean): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const repo = (await getActivityRepositories()).find((candidate) => candidate.id === repoId)
    if (!repo) return { success: false, error: 'Ese repositorio ya no está en GitHub. Recarga la página.' }

    // Sin caché: decide si hay que crear la ficha
    const all = await db.select().from(projects)
    const existing =
      all.find((project) => project.repoId === repo.id) ?? all.find((project) => isProjectOfRepo(project, repo))
    if (existing) {
      const edition = parseEdition(existing.content)
      if (
        visible &&
        (!edition ||
          badMedia(
            [
              existing.title,
              existing.slug,
              existing.description,
              existing.status,
              edition.challenge,
              edition.solution,
              edition.result,
              ...edition.features.map((f) => f.text),
              ...(existing.techStack ?? []),
            ].join(' '),
          ))
      )
        return { success: false, error: 'Revisa la ficha en el editor antes de publicarla.' }
      await db
        .update(projects)
        .set({ repoId, published: visible, updatedAt: new Date() })
        .where(eq(projects.id, existing.id))
      revalidateProjects(existing.slug)
      return { success: true, id: existing.id }
    }
    if (!visible) return { success: true }

    return { success: false, error: 'Crea y revisa la ficha antes de publicarla.' }
  } catch (err) {
    console.error('[setRepoVisible error]', err)
    return { success: false, error: 'No se pudo cambiar la visibilidad del proyecto.' }
  }
}

export async function saveProject(
  _prevState: ProjectActionResult,
  formData: FormData,
): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const id = formData.get('id') ? Number(formData.get('id')) : null
    const title = (formData.get('title') as string)?.trim()
    if (!title) return { success: false, error: 'El título es obligatorio.' }

    const rawSlug = (formData.get('slug') as string)?.trim()
    const slug = slugify(rawSlug || title)
    if (!slug) return { success: false, error: 'El slug no puede quedar vacío.' }

    const techStack = ((formData.get('techStack') as string | null) ?? '')
      .split(',')
      .map((tech) => tech.trim())
      .filter(Boolean)

    const previous = id
      ? await db.query.projects.findFirst({ where: eq(projects.id, id), with: { images: true } })
      : null
    if (id && !previous) return { success: false, error: 'Proyecto no encontrado.' }
    const edition = parseEdition(String(formData.get('content') ?? ''))
    if (!edition || edition.features.length > 5)
      return { success: false, error: 'Revisa los apartados de la ficha.' }
    const approved = new Set(
      previous?.images
        .filter((i) => (i.kind === 'content' || i.kind === 'mockup') && !badMedia(i.key.replace(/\d{6,}/g, '')))
        .map((i) => i.id),
    )
    if (edition.album.some((a) => !approved.has(a.id) || badMedia(a.caption)))
      return { success: false, error: 'Revisa los archivos y títulos de la galería.' }
    const liveUrl = String(formData.get('liveUrl') || '').trim()
    const repoUrl = String(formData.get('repoUrl') || '').trim()
    if (repoUrl && !parseGithubUrl(repoUrl)) return { success: false, error: 'Revisa el enlace de GitHub.' }
    if (liveUrl && !publicProjectLink(liveUrl))
      return { success: false, error: 'Usa una URL pública HTTPS sin rutas internas.' }
    const visible = [
      title,
      slug,
      formData.get('status'),
      formData.get('description'),
      edition.challenge,
      edition.solution,
      edition.result,
      ...edition.features.map((f) => f.text),
      ...techStack,
    ].join('\n')
    if (formData.get('published') === 'true' && (findLeaks(visible).length || badMedia(visible)))
      return {
        success: false,
        error: 'El texto contiene posibles datos privados o menciones internas. Revísalo antes de publicar.',
      }
    let coverUrl = previous?.coverUrl ?? null
    let coverKey = previous?.coverKey ?? null
    const coverFile = formData.get('cover')
    if (formData.has('coverId')) {
      const selected = previous?.images.find((a) => a.id === Number(formData.get('coverId')))
      if (!selected || !approved.has(selected.id))
        return { success: false, error: 'Elige una portada válida de la biblioteca de este proyecto.' }
      coverKey = selected.key
      coverUrl = selected.url
    } else if (coverFile instanceof File && coverFile.size) {
      if (formData.get('reviewed') !== 'true')
        return { success: false, error: 'Revisa la portada antes de subirla.' }
      const uploaded = await checkedImage(coverFile, slug, 'cover')
      coverKey = uploaded.key
      coverUrl = uploaded.url
    }
    const values = {
      slug,
      title,
      description: (formData.get('description') as string) || null,
      content: JSON.stringify(edition),
      coverUrl,
      coverKey,
      techStack,
      highlights: linesToArray((formData.get('highlights') as string) || ''),
      features: linesToArray((formData.get('features') as string) || ''),
      status: (formData.get('status') as string) || null,
      periodStart: (formData.get('periodStart') as string) || null,
      periodEnd: (formData.get('periodEnd') as string) || null,
      liveUrl: liveUrl || null,
      repoUrl: repoUrl || null,
      repoId:
        previous?.repoUrl === repoUrl
          ? previous.repoId
          : repoUrl
            ? ((await getActivityRepositories().catch(() => [])).find((repo) => repo.url === repoUrl)?.id ?? null)
            : null,
      published: formData.get('published') === 'true',
      updatedAt: new Date(),
    }

    let projectId = id
    if (id) {
      await db.update(projects).set(values).where(eq(projects.id, id))
    } else {
      const [created] = await db.insert(projects).values(values).returning({ id: projects.id })
      projectId = created.id
    }

    if (previous?.coverKey && previous.coverKey !== coverKey && !previous.images.some((a) => a.key === previous.coverKey))
      await deleteFile(previous.coverKey)
    if (previous && previous.slug !== slug) revalidateProjectPage(previous.slug)
    revalidateProjects(slug)
    revalidatePath(`/admin/projects/${projectId}`)
    return { success: true, id: projectId! }
  } catch (err) {
    console.error('[saveProject error]', err)
    return { success: false, error: 'Error al guardar el proyecto.' }
  }
}

async function checkedImage(file: File, slug: string, kind: string) {
  if (
    !['image/png', 'image/jpeg', 'image/webp', 'image/avif'].includes(file.type) ||
    file.size > 4000000 ||
    badMedia(file.name.replace(/\d{6,}/g, ''))
  )
    throw new Error('Imagen no admitida')
  const bytes = Buffer.from(await file.arrayBuffer())
  const pic = sharp(bytes, { limitInputPixels: 40000000 })
  const info = await pic.metadata()
  if (!['png', 'jpeg', 'webp', 'heif'].includes(info.format ?? '') || (info.pages ?? 1) > 1)
    throw new Error('Se requiere una captura estática')
  // Un único bloque VP8 sin metadatos ni datos anexos. Valida también los píxeles
  // antes de conservar el WebP del estudio sin otra compresión con pérdidas.
  const simpleWebp = info.format === 'webp' && info.width === 2560 && info.height === 1440 &&
    bytes.toString('ascii', 8, 16) === 'WEBPVP8 ' && bytes.readUInt32LE(4) === bytes.length - 8 &&
    bytes.readUInt32LE(16) + (bytes.readUInt32LE(16) % 2) === bytes.length - 20
  if (simpleWebp) await pic.raw().toBuffer()
  const clean = simpleWebp ? bytes : await pic.rotate().webp({ quality: 90 }).toBuffer()
  return uploadFile(clean, `proyectos/${slug}/${kind}-${randomUUID()}.webp`, 'image/webp')
}

export async function uploadReviewedImage(projectId: number, kind: 'content' | 'mockup', data: FormData) {
  if (!(await getAdminUser())) return { error: 'No autorizado.' }
  const file = data.get('file')
  if (!(file instanceof File) || data.get('reviewed') !== 'true' || !['content', 'mockup'].includes(kind))
    return { error: 'Falta revisar la imagen.' }
  const project = await db.query.projects.findFirst({ where: eq(projects.id, projectId) })
  if (!project) return { error: 'Guarda el proyecto primero.' }
  try {
    const asset = await checkedImage(file, project.slug, kind)
    const [image] = await db
      .insert(projectImages)
      .values({ ...asset, kind, projectId, sortOrder: Date.now() % 2147483647 })
      .returning()
    updateTag(PROJECTS_CACHE_TAG)
    revalidatePath('/admin/projects/' + projectId)
    return { image }
  } catch {
    return { error: 'Usa una imagen pública PNG, JPEG, AVIF o WebP de hasta 4 MB sin referencias internas.' }
  }
}

export async function prepareProjectVideo(projectId: number, type: string, size: number) {
  if (!(await getAdminUser())) return { error: 'No autorizado.' }
  const extension = videoExtension(type)
  if (!extension || !acceptsProjectVideo(type, size)) return { error: 'Elige un MP4 o WebM de hasta 100 MB.' }
  const project = await db.query.projects.findFirst({ where: eq(projects.id, projectId), columns: { id: true } })
  if (!project) return { error: 'Guarda el proyecto antes de subir el vídeo.' }
  const key = `demos/${project.id}/${randomUUID()}.${extension}`
  return { key }
}

export async function uploadVideoPart(projectId: number, key: string, index: number, data: FormData) {
  if (!(await getAdminUser()) || !projectVideoKey(projectId, key) || data.get('reviewed') !== 'true')
    throw new Error('Subida no autorizada')
  const file = data.get('file')
  if (
    !(file instanceof File) ||
    !file.size ||
    file.size > MAX_PROXIED_VIDEO_BYTES ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= 27
  )
    throw new Error('Fragmento no válido')
  const buffer = Buffer.from(await file.arrayBuffer())
  if (!index && !hasVideoHeader(buffer, key)) throw new Error('Formato no válido')
  await uploadFile(buffer, key + '.part-' + index, 'application/octet-stream')
}

function hasVideoHeader(buffer: Buffer, key: string) {
  return key.endsWith('.mp4')
    ? buffer.toString('ascii', 4, 8) === 'ftyp'
    : buffer.subarray(0, 4).toString('hex') === '1a45dfa3'
}

export async function finishVideo(
  projectId: number,
  key: string,
  size: number,
  cancel = false,
): Promise<ProjectActionResult> {
  const type = 'video/' + projectVideoKey(projectId, key)
  if (!(await getAdminUser()) || !acceptsProjectVideo(type, size))
    return { success: false, error: 'Archivo no válido.' }
  const sizes = Array.from({ length: Math.ceil(size / MAX_PROXIED_VIDEO_BYTES) }, (_, i) =>
    Math.min(MAX_PROXIED_VIDEO_BYTES, size - i * MAX_PROXIED_VIDEO_BYTES),
  )
  try {
    if (cancel) return { success: false }
    await joinVideoParts(key, type, sizes)
    return await saveProjectVideo(projectId, key)
  } catch {
    return { success: false, error: 'No se pudo completar la subida.' }
  } finally {
    await Promise.allSettled(sizes.map((_, i) => deleteFile(key + '.part-' + i)))
  }
}

async function saveProjectVideo(projectId: number, key: string): Promise<ProjectActionResult> {
  if (!(await getAdminUser())) return { success: false, error: 'No autorizado.' }
  const extension = projectVideoKey(projectId, key)
  if (!extension) return { success: false, error: 'El archivo no pertenece al proyecto.' }
  try {
    const metadata = await headObject(key)
    if (
      metadata.ContentType !== `video/${extension}` ||
      !acceptsProjectVideo(metadata.ContentType, metadata.ContentLength ?? 0)
    ) {
      return { success: false, error: 'El vídeo no tiene el formato o tamaño esperado.' }
    }
    const result = await db.transaction(async (tx) => {
      const [project] = await tx
        .update(projects)
        .set({ updatedAt: new Date() })
        .where(eq(projects.id, projectId))
        .returning({ slug: projects.slug })
      if (!project) return undefined
      const filter = and(eq(projectImages.projectId, projectId), eq(projectImages.kind, 'video'))
      const previous = await tx.delete(projectImages).where(filter).returning({ key: projectImages.key })
      await tx
        .insert(projectImages)
        .values({ projectId, key, kind: 'video', url: `${process.env.R2_PUBLIC_URL}/${key}` })
      return { ...project, previous }
    })
    if (!result) return { success: false, error: 'Proyecto no encontrado.' }
    await Promise.all(result.previous.filter((item) => item.key !== key).map((item) => deleteFile(item.key)))
    revalidateProjects(result.slug)
    revalidatePath(`/admin/projects/${projectId}`)
    return { success: true }
  } catch {
    return { success: false, error: 'No se pudo verificar y guardar el vídeo.' }
  }
}

export async function deleteProject(id: number): Promise<ProjectActionResult & { warning?: string }> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, id),
      with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } },
    })
    if (!project) return { success: false, error: 'Proyecto no encontrado.' }

    // Primero la ficha: si falla la base de datos, sigue teniendo sus archivos.
    await db.delete(projects).where(eq(projects.id, id))
    revalidateProjects(project.slug)

    const keys = new Set(project.images.map((image) => image.key))
    if (project.coverKey) keys.add(project.coverKey)
    const left = await deleteFiles([...keys])
    if (!left.length) return { success: true }
    const folders = [...new Set(left.map((key) => key.slice(0, key.lastIndexOf('/'))))]
    return {
      success: true,
      warning: `Ficha eliminada, pero ${left.length === 1 ? 'un archivo sigue' : `${left.length} archivos siguen`} en R2. Bórralos desde Cloudflare, en ${folders.join(' y ')}.`,
    }
  } catch (err) {
    console.error('[deleteProject error]', err)
    return { success: false, error: 'Error al borrar el proyecto.' }
  }
}

export async function deleteLibraryImages(
  projectId: number,
  ids: number[],
): Promise<ProjectActionResult & { warning?: string }> {
  if (!(await getAdminUser())) return { success: false, error: 'No autorizado.' }
  if (!Array.isArray(ids) || !ids.length || !ids.every(Number.isSafeInteger))
    return { success: false, error: 'Selección no válida.' }
  const selected = new Set(ids)
  try {
    const result = await db.transaction(async (tx) => {
      const [project] = await tx
        .select({ slug: projects.slug, content: projects.content, cover: projects.coverKey })
        .from(projects)
        .where(eq(projects.id, projectId))
        .for('update')
      if (!project) throw new Error('Proyecto no encontrado')
      const removed = await tx
        .delete(projectImages)
        .where(
          and(
            eq(projectImages.projectId, projectId),
            inArray(projectImages.kind, ['mockup', 'content']),
            inArray(projectImages.id, [...selected]),
          ),
        )
        .returning({ key: projectImages.key })
      // Una selección desactualizada o de otro proyecto revierte todo el lote.
      if (removed.length !== selected.size || removed.some((a) => a.key === project.cover))
        throw new Error('Selección no válida')
      const saved = parseEdition(project.content)
      if (saved) {
        saved.album = saved.album.filter((item) => !selected.has(item.id))
        for (const feature of saved.features)
          if (feature.imageId != null && selected.has(feature.imageId)) delete feature.imageId
        await tx
          .update(projects)
          .set({ content: JSON.stringify(saved), updatedAt: new Date() })
          .where(eq(projects.id, projectId))
      }
      return { slug: project.slug, keys: removed.map((a) => a.key) }
    })
    revalidateProjects(result.slug)
    revalidatePath('/admin/projects/' + projectId)
    if ((await deleteFiles(result.keys)).length)
      return {
        success: true,
        warning: 'Retiradas de la biblioteca y la ficha. Algunos archivos podrían seguir accesibles en R2.',
      }
    return { success: true }
  } catch (error) {
    console.error('[deleteLibraryImages]', error)
    return {
      success: false,
      error: 'No se pudo borrar la selección. Actualiza la biblioteca e inténtalo de nuevo.',
    }
  }
}

export async function deleteProjectImage(imageId: number, projectSlug: string): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const [image] = await db.select().from(projectImages).where(eq(projectImages.id, imageId))
    if (!image) return { success: false, error: 'Imagen no encontrada.' }
    if (await db.query.projects.findFirst({ where: eq(projects.coverKey, image.key), columns: { id: true } }))
      return { success: false, error: 'Elige otra portada y guarda antes de borrar esta imagen.' }

    // Primero la base de datos: si falla, el archivo sigue disponible y no quedan referencias rotas.
    const [owner] = await db.select({ slug: projects.slug }).from(projects).where(eq(projects.id, image.projectId))
    await db.delete(projectImages).where(eq(projectImages.id, imageId))
    await deleteFile(image.key)

    updateTag(PROJECTS_CACHE_TAG)
    revalidatePath('/admin/projects')
    revalidatePath(`/admin/projects/${image.projectId}`)
    revalidateProjectPage(owner?.slug ?? projectSlug)
    return { success: true }
  } catch (err) {
    console.error('[deleteProjectImage error]', err)
    return { success: false, error: 'Error al borrar la imagen.' }
  }
}
