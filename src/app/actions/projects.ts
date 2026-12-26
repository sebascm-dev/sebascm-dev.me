'use server'

import { cache } from 'react'
import { revalidatePath, unstable_cache, updateTag } from 'next/cache'
import { eq, desc, and, isNotNull, isNull, ne, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { projects, projectImages } from '@/lib/schema'
import { uploadFile, deleteFile } from '@/lib/r2'
import { getAdminUser } from '@/lib/auth'
import { detectStackFromRepoUrl } from '@/lib/github/detect-stack'
import { parseGithubUrl } from '@/lib/github/client'
import { getActivityRepositories } from '@/lib/github/queries'
import { fillMarkers } from '@/lib/capture-markers'
import { isProjectOfRepo } from '@/lib/project-repos'
import { siteRepoId } from '@/lib/site'
import { generateProjectBrief } from '@/lib/ai/generate-project-brief'

export type ProjectActionResult = {
  success: boolean
  error?: string
  id?: number
  /** El texto, si al subir una captura ha ocupado su hueco */
  content?: string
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
  return value.split('\n').map((line) => line.trim()).filter(Boolean)
}

// --- Lecturas (caché selectiva invalidada al instante con updateTag al guardar/borrar) ---

const PROJECTS_CACHE_TAG = 'projects'

const readProjectsList = cache(
  unstable_cache(
    async () => db.select().from(projects).orderBy(desc(projects.createdAt)),
    ['projects-list'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] }
  )
)

const readProjectWithImages = cache(
  unstable_cache(
    async (id: number) =>
      db.query.projects.findFirst({
        where: eq(projects.id, id),
        with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } },
      }),
    ['project-by-id'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] }
  )
)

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
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] }
  )
)

const readPublishedProjectBySlug = cache(
  unstable_cache(
    async (slug: string) =>
      db.query.projects.findFirst({
        where: and(eq(projects.slug, slug), eq(projects.published, true)),
        with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } },
      }),
    ['project-by-slug'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] }
  )
)

const readPublishedProjectSlugs = cache(
  unstable_cache(
    async () =>
      db
        .select({ slug: projects.slug })
        .from(projects)
        .where(eq(projects.published, true)),
    ['projects-published-slugs'],
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] }
  )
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
    { revalidate: 300, tags: [PROJECTS_CACHE_TAG] }
  )
)

export async function listProjects() {
  return readProjectsList()
}

export async function getProjectWithImages(id: number) {
  return readProjectWithImages(id)
}

/** Repositorios de los proyectos publicados: los que salen en la gráfica de la portada */
export async function getPublishedRepoIds() {
  return readPublishedRepoIds()
}

/** Últimos N proyectos publicados, para la home (sin este mismo portfolio) */
export async function getRecentPublishedProjects(limit = 3) {
  return readRecentPublishedProjects(limit)
}

/** Proyecto publicado por slug, con sus imágenes — para la página de detalle */
export async function getPublishedProjectBySlug(slug: string) {
  return readPublishedProjectBySlug(slug)
}

/** Slugs de proyectos publicados — usado por generateStaticParams para prerrender */
export async function getPublishedProjectSlugs() {
  return readPublishedProjectSlugs()
}

// --- Escrituras ---

/** La ficha se guarda dos veces: suelta y como se abre desde el Hero */
function revalidateProjectPage(slug: string) {
  revalidatePath(`/proyectos/${slug}`)
  revalidatePath(`/(.)proyectos/${slug}`)
}

/** Refresca todo lo que depende de los proyectos: panel, portada, gráfica y ficha pública */
function revalidateProjects(slug: string) {
  updateTag(PROJECTS_CACHE_TAG)
  revalidatePath('/admin/projects')
  revalidatePath('/api/github/activity')
  revalidatePath('/')
  revalidateProjectPage(slug)
}

/**
 * Muestra u oculta un repositorio en la web. La primera vez crea su ficha con lo que ya sabe GitHub;
 * al ocultarlo la ficha se conserva, para no perder lo escrito.
 */
export async function setRepoVisible(repoId: string, visible: boolean): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const repo = (await getActivityRepositories()).find((candidate) => candidate.id === repoId)
    if (!repo) return { success: false, error: 'Ese repositorio ya no está en GitHub. Recarga la página.' }

    // Sin caché: decide si hay que crear la ficha
    const all = await db.select().from(projects)
    const existing = all.find((project) => project.repoId === repo.id) ?? all.find((project) => isProjectOfRepo(project, repo))
    if (existing) {
      await db.update(projects).set({ repoId, published: visible, updatedAt: new Date() }).where(eq(projects.id, existing.id))
      revalidateProjects(existing.slug)
      return { success: true, id: existing.id }
    }
    if (!visible) return { success: true }

    const { techs, liveUrl } = await detectStackFromRepoUrl(repo.url)
    const taken = new Set(all.map((project) => project.slug))
    const base = slugify(repo.name) || 'proyecto'
    let slug = base
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`

    const [created] = await db.insert(projects).values({
      slug,
      title: repo.name,
      repoId,
      repoUrl: repo.url,
      liveUrl: liveUrl ?? null,
      techStack: techs,
      published: true,
      // La portada ordena por esta fecha: cuenta cuándo nació el proyecto, no cuándo se marcó
      createdAt: new Date(repo.createdAt),
    }).returning({ id: projects.id })
    revalidateProjects(slug)
    return { success: true, id: created.id }
  } catch (err) {
    console.error('[setRepoVisible error]', err)
    return { success: false, error: 'No se pudo cambiar la visibilidad del proyecto.' }
  }
}

export async function saveProject(_prevState: ProjectActionResult, formData: FormData): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const id = formData.get('id') ? Number(formData.get('id')) : null
    const title = (formData.get('title') as string)?.trim()
    if (!title) return { success: false, error: 'El título es obligatorio.' }

    const rawSlug = (formData.get('slug') as string)?.trim()
    const slug = slugify(rawSlug || title)
    if (!slug) return { success: false, error: 'El slug no puede quedar vacío.' }

    const techStack = (formData.get('techStack') as string)
      .split(',')
      .map((tech) => tech.trim())
      .filter(Boolean)

    // --- Portada ---
    let coverUrl = (formData.get('existingCoverUrl') as string) || null
    let coverKey = (formData.get('existingCoverKey') as string) || null
    const coverFile = formData.get('cover') as File | null

    if (coverFile && coverFile.size > 0) {
      if (coverKey) await deleteFile(coverKey)
      const buffer = Buffer.from(await coverFile.arrayBuffer())
      const key = `proyectos/${slug}/cover-${Date.now()}-${coverFile.name}`
      const uploaded = await uploadFile(buffer, key, coverFile.type)
      coverUrl = uploaded.url
      coverKey = uploaded.key
    }

    const values = {
      slug,
      title,
      description: (formData.get('description') as string) || null,
      content: (formData.get('content') as string) || null,
      coverUrl,
      coverKey,
      techStack,
      highlights: linesToArray((formData.get('highlights') as string) || ''),
      features: linesToArray((formData.get('features') as string) || ''),
      status: (formData.get('status') as string) || null,
      periodStart: (formData.get('periodStart') as string) || null,
      periodEnd: (formData.get('periodEnd') as string) || null,
      liveUrl: (formData.get('liveUrl') as string) || null,
      repoUrl: (formData.get('repoUrl') as string) || null,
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

    // --- Imágenes subidas a un hueco del texto: cada una ocupa el suyo ---
    const captures = new Map<number, string>()
    for (const [field, file] of formData) {
      const index = field.match(/^capture-(\d+)$/)?.[1]
      if (!index || typeof file === 'string' || file.size === 0) continue
      const [url] = await uploadGalleryFiles([file], 'content', slug, projectId!)
      captures.set(Number(index), url)
    }
    let content = values.content
    if (content && captures.size > 0) {
      content = fillMarkers(content, captures)
      await db.update(projects).set({ content }).where(eq(projects.id, projectId!))
    }

    // --- Galería (mockups + imágenes del contenido) ---
    await uploadGalleryFiles(formData.getAll('mockupImages') as File[], 'mockup', slug, projectId!)
    await uploadGalleryFiles(formData.getAll('contentImages') as File[], 'content', slug, projectId!)

    revalidateProjects(slug)
    revalidatePath(`/admin/projects/${projectId}`)
    return { success: true, id: projectId!, ...(captures.size > 0 && { content: content ?? '' }) }
  } catch (err) {
    console.error('[saveProject error]', err)
    return { success: false, error: 'Error al guardar el proyecto.' }
  }
}

async function uploadGalleryFiles(files: File[], kind: 'mockup' | 'content', slug: string, projectId: number): Promise<string[]> {
  const urls: string[] = []
  const existingCount = await db.$count(projectImages, and(eq(projectImages.projectId, projectId), eq(projectImages.kind, kind)))

  let sortOrder = existingCount
  for (const file of files) {
    if (!file || file.size === 0) continue
    const buffer = Buffer.from(await file.arrayBuffer())
    const key = `proyectos/${slug}/${kind}-${Date.now()}-${file.name}`
    const uploaded = await uploadFile(buffer, key, file.type)
    await db.insert(projectImages).values({ projectId, url: uploaded.url, key: uploaded.key, kind, sortOrder: sortOrder++ })
    urls.push(uploaded.url)
  }
  return urls
}

export async function deleteProject(id: number): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const project = await db.query.projects.findFirst({
      where: eq(projects.id, id),
      with: { images: { orderBy: (image, { asc }) => asc(image.sortOrder) } },
    })
    if (!project) return { success: false, error: 'Proyecto no encontrado.' }

    if (project.coverKey) await deleteFile(project.coverKey)
    for (const image of project.images) {
      await deleteFile(image.key)
    }

    await db.delete(projects).where(eq(projects.id, id))

    revalidateProjects(project.slug)
    return { success: true }
  } catch (err) {
    console.error('[deleteProject error]', err)
    return { success: false, error: 'Error al borrar el proyecto.' }
  }
}

export async function deleteProjectImage(imageId: number, projectSlug: string): Promise<ProjectActionResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }

  try {
    const [image] = await db.select().from(projectImages).where(eq(projectImages.id, imageId))
    if (!image) return { success: false, error: 'Imagen no encontrada.' }

    await deleteFile(image.key)
    await db.delete(projectImages).where(eq(projectImages.id, imageId))

    updateTag(PROJECTS_CACHE_TAG)
    revalidatePath('/admin/projects')
    revalidateProjectPage(projectSlug)
    return { success: true }
  } catch (err) {
    console.error('[deleteProjectImage error]', err)
    return { success: false, error: 'Error al borrar la imagen.' }
  }
}

export type DetectStackResult = {
  success: boolean
  techs?: string[]
  liveUrl?: string
  error?: string
}

/** Lee dependencies/devDependencies, lenguajes y el "Website" del repo, y devuelve lo que encuentra */
export async function detectProjectStack(repoUrl: string): Promise<DetectStackResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }
  if (!repoUrl.trim()) return { success: false, error: 'Pega primero la URL del repositorio.' }

  const result = await detectStackFromRepoUrl(repoUrl.trim())
  if (result.error) return { success: false, error: result.error }
  return { success: true, techs: result.techs, liveUrl: result.liveUrl }
}

export type GenerateFromRepoResult = {
  success: boolean
  title?: string
  slug?: string
  description?: string
  highlights?: string[]
  features?: string[]
  techStack?: string[]
  status?: string
  liveUrl?: string | null
  periodStart?: string | null
  periodEnd?: string | null
  content?: string
  mockupIdeas?: string[]
  /** Lo que ha cambiado la revisión de privacidad y lo que conviene mirar antes de publicar */
  notices?: string[]
  error?: string
}

/**
 * Lee el repo y le pide a OpenAI una ficha completa: título, descripción, highlights,
 * funcionalidades, stack, estado, período y el texto por escenas, con los huecos de sus capturas.
 * Pasa una revisión de privacidad. No genera portada: esa se sube a mano.
 */
export async function generateProjectFromRepo(repoUrl: string, authorNotes?: string): Promise<GenerateFromRepoResult> {
  const admin = await getAdminUser()
  if (!admin) return { success: false, error: 'No autorizado.' }
  if (!repoUrl.trim()) return { success: false, error: 'Pega primero la URL del repositorio.' }
  if (!process.env.OPENAI_API_KEY) return { success: false, error: 'Falta configurar OPENAI_API_KEY en el servidor.' }

  const parsed = parseGithubUrl(repoUrl.trim())
  if (!parsed) return { success: false, error: 'Eso no parece una URL de GitHub (github.com/usuario/repo).' }

  let brief
  try {
    brief = await generateProjectBrief(repoUrl.trim(), parsed.name, authorNotes)
  } catch (err) {
    console.error('[generateProjectFromRepo brief error]', err)
    return { success: false, error: err instanceof Error ? err.message : 'Falló la generación con OpenAI.' }
  }

  const slug = slugify(brief.title) || slugify(parsed.name)

  return {
    success: true,
    title: brief.title,
    slug,
    description: brief.description,
    highlights: brief.highlights,
    features: brief.features,
    techStack: brief.techStack.map((tech) => tech.name),
    status: brief.status,
    liveUrl: brief.links.demo,
    periodStart: brief.period.start,
    periodEnd: brief.period.end,
    content: brief.content,
    mockupIdeas: brief.mockupIdeas,
    notices: brief.notices,
  }
}
