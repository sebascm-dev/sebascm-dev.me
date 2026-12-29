'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SidebarToggle, useSidebar } from '@/components/admin/Sidebar'
import Link from 'next/link'
import {
  IconArrowLeft,
  IconDeviceFloppy,
  IconBrandGithub,
  IconLock,
  IconLockOpen,
  IconCopy,
  IconSparkles,
} from '@tabler/icons-react'
import { saveProject } from '@/app/actions/projects'
import { readProjectStream, type LiveCopy, type GenerateFromRepoResult } from '@/lib/project-stream'
import {
  editionFor,
  frameGuide,
  introduction,
  filmPrompt,
  projectView,
  suggestImage,
  badMedia,
  type ProjectInput,
} from '@/lib/project-editor'
import { projectSummary } from '@/lib/public-project'
import { isProjectOfRepo } from '@/lib/project-repos'
import { plotTheme } from '@/lib/project-plot'
import { toast } from '@/lib/toast'
import { ProjectVideo } from './ProjectVideo'
import { AgentGallery } from './AgentGallery'
import { ProjectMedia } from './ProjectMedia'
import { TechStackPicker } from './TechStackPicker'
import { ProjectPreview } from './ProjectPreview'
import s from './editor.module.css'

type Props = {
  initialData: (ProjectInput & { id: number; published: boolean | null }) | null
  source?: string
  repositories: { id: string; name: string; url: string; isPrivate: boolean; pushedAt?: string | null }[]
  recent: { slug: string; title: string; description: string | null }[]
}
const month = (v?: string | null) => v?.replace(/^(\d\d)-(\d{4})$/, '$2-$1') ?? ''
const tabs = ['Ficha', 'Galería', 'Vídeo', 'GitHub']
const slugify = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export function ProjectForm({ initialData: p, source, repositories, recent }: Props) {
  const router = useRouter()
  const sidebar = useSidebar()
  const [tab, setTab] = useState(p ? 0 : 3)
  const [pending, start] = useTransition()
  const [phase, setPhase] = useState('')
  const [live, setLive] = useState<LiveCopy>({})
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const generating = !!phase
  const [proposal, setProposal] = useState<GenerateFromRepoResult>()
  const [notes, setNotes] = useState('')
  const [cover, setCover] = useState<File>()
  const [coverId, setCoverId] = useState<number>()
  const [reviewed, setReviewed] = useState(false)
  const [preview, setPreview] = useState('')
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  const [d, set] = useState(() => ({
    ...editionFor(p ?? { slug: '', title: '' }),
    title: p?.title ?? '',
    slug: p?.slug ?? '',
    description: p ? introduction(p) : '',
    status: p?.status ?? '',
    periodStart: month(p?.periodStart),
    periodEnd: month(p?.periodEnd),
    published: !!p?.published,
    techStack: p?.techStack ?? [],
    liveUrl: p?.liveUrl ?? '',
    repoUrl: p?.repoUrl ?? repositories.find((r) => r.url === source)?.url ?? '',
  }))
  const patch = (values: Partial<typeof d>, key?: string) =>
    set((old) => ({ ...old, ...values, ...(key ? { locks: Array.from(new Set([...old.locks, key])) } : {}) }))
  const repo = repositories.find((r) => isProjectOfRepo({ repoId: null, repoUrl: d.repoUrl }, r))
  const images = p?.images ?? []
  const coverUrl = cover ? preview : images.find((a) => a.id === coverId)?.url ?? p?.coverUrl
  const video = images.find((a) => a.kind === 'video')
  const theme = plotTheme(
    d,
    recent.map((item) => (item.slug === p?.slug ? d : item)),
  )
  const prompt = filmPrompt(d.title, d.description, d.guide)
  const lock = (key: string) => {
    const locked = d.locks.includes(key)
    const label = locked ? 'Permitir que GitHub actualice este campo' : 'Proteger de la siguiente generación'
    return (
      <button
        className={s.lock}
        title={label}
        aria-label={label}
        aria-pressed={locked}
        onClick={() => patch({ locks: locked ? d.locks.filter((k) => k !== key) : [...d.locks, key] })}
      >
        {locked ? <IconLock size={14} /> : <IconLockOpen size={14} />}
      </button>
    )
  }
  const field = (
    key: 'title' | 'description' | 'challenge' | 'solution' | 'liveUrl',
    label: string,
    max: number,
    lines = 1,
  ) => {
    const props = {
      'aria-label': label,
      maxLength: max,
      value: d[key],
      onChange: (e: { target: { value: string } }) => {
        const value = e.target.value
        patch(
          {
            [key]: value,
            ...(key === 'title' && !p && d.slug === slugify(d.title) ? { slug: slugify(value) } : {}),
          },
          key,
        )
      },
    }
    return (
      <div>
        <div className={s.caption}>
          {label}
          <small>
            {d[key].length} / {max}
          </small>
          {lock(key)}
        </div>
        {lines === 1 ? <input {...props} /> : <textarea {...props} rows={lines} />}
      </div>
    )
  }
  const proposedValues = (r: GenerateFromRepoResult) => {
    const features = (r.features ?? []).slice(0, 5).map((text) => ({ text, imageId: suggestImage(text, d.album) }))
    const values: Partial<typeof d> = {
      ...projectSummary(r.content),
      title: r.title || d.title,
      description: r.description || d.description,
      features,
      techStack: r.techStack?.slice(0, 6) ?? d.techStack,
      status: r.status || d.status,
      periodStart: month(r.periodStart) || d.periodStart,
      periodEnd: month(r.periodEnd) || d.periodEnd,
      liveUrl: r.liveUrl || d.liveUrl,
    }
    for (const key of Object.keys(values) as (keyof typeof values)[]) if (d.locks.includes(key)) delete values[key]
    return values
  }
  const apply = (r: GenerateFromRepoResult) => {
    const values = proposedValues(r)
    patch({ ...values, guide: r.guide ? frameGuide(r.guide) : d.guide, slug: d.slug || slugify(values.title || d.title) })
    setProposal(undefined)
    setTab(0)
  }
  const showing = tab === 3 && (generating || !!proposal)
  const shown = !showing
    ? d
    : {
        ...d,
        ...(proposal
          ? proposedValues(proposal)
          : Object.fromEntries(Object.entries(live).filter(([key]) => !d.locks.includes(key)))),
      }
  const view = projectView(
    { ...shown, features: undefined, images, coverUrl },
    shown,
    repo?.isPrivate === false,
    video && p ? '/api/project-video/' + p.slug + '/' + video.id : undefined,
  )

  async function generate() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setProposal(undefined)
    setLive({})
    setPhase('Leyendo el repositorio…')
    try {
      const response = await fetch('/api/admin/project-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: d.repoUrl, notes }),
        signal: controller.signal,
      })
      await readProjectStream(response, (e) => {
        if (controller.signal.aborted) return
        if (e.type === 'reading')
          setPhase(e.files ? 'Analizando GitHub · ' + e.files + ' archivos' : 'Leyendo el repositorio…')
        if (e.type === 'writing') {
          setPhase('Escribiendo la ficha…')
          setLive(e.copy)
        }
        if (e.type === 'planning') setPhase('Preparando capturas y guion…')
        if (e.type === 'reviewing') setPhase('Revisando privacidad…')
        if (e.type === 'done') setProposal(e.result)
      })
    } catch (error) {
      if (!controller.signal.aborted)
        toast.error(error instanceof Error ? error.message : 'No se pudo generar la propuesta.')
    } finally {
      request.current = null
      setPhase('')
      setLive({})
    }
  }
  const save = () =>
    start(async () => {
      const data = new FormData()
      if (p) data.set('id', String(p.id))
      const { version, challenge, solution, features, album, locks, guide, original, showRepo, ...fields } = d
      for (const [key, value] of Object.entries(fields)) data.set(key, String(value))
      data.set(
        'content',
        JSON.stringify({ version, challenge, solution, features, album, locks, guide, original, showRepo }),
      )
      data.set('features', features.map((f) => f.text).join('\n'))
      data.set('highlights', features.map((f) => f.text).join('\n'))
      if (coverId !== undefined) data.set('coverId', String(coverId))
      if (cover) {
        data.set('cover', cover)
        data.set('reviewed', String(reviewed))
      }
      try {
        const result = await saveProject({ success: false }, data)
        if (!result.success) return void toast.error(result.error || 'Error al guardar.')
        toast.success('Proyecto guardado')
        setPreview('')
        setCover(undefined)
        setReviewed(false)
        if (!p) router.replace('/admin/projects/' + result.id)
        else router.refresh()
      } catch {
        toast.error('Error al guardar. Comprueba la conexión.')
      }
    })
  return (
    <section aria-label="Editor de proyectos" className={s.studio} data-sidebar={sidebar?.open}>
      <header className={s.bar}>
        <SidebarToggle />
        <Link aria-label="Volver a proyectos" href="/admin/projects">
          <IconArrowLeft size={17} />
          Proyectos
        </Link>
        <h1>{d.title || 'Nuevo proyecto'}</h1>
        <label>
          <input type="checkbox" checked={d.published} onChange={(e) => patch({ published: e.target.checked })} />
          {d.published ? 'Visible en la web' : 'Borrador'}
        </label>
        <button
          className={s.primary}
          disabled={showing || pending || !d.title.trim() || (!!cover && !reviewed)}
          onClick={save}
        >
          <IconDeviceFloppy size={16} />
          {pending ? 'Guardando…' : d.published ? 'Guardar y publicar' : 'Guardar'}
        </button>
      </header>
      <aside className={s.tools}>
        <nav className={s.segment}>
          {tabs.map((name, i) => (
            <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {i === 3 && <IconBrandGithub size={15} />}
              {name}
            </button>
          ))}
        </nav>
        <div key={tab} className={s.scroll}>
          {tab === 0 && (
            <>
              {field('title', 'Título', 80)}
              <label>
                Dirección de la ficha
                <input
                  value={d.slug}
                  onChange={(e) => patch({ slug: e.target.value })}
                  placeholder="nombre-del-proyecto"
                />
              </label>
              {field('description', 'Qué permite hacer', 210, 3)}
              {field('challenge', 'El reto', 215, 3)}
              {field('solution', 'Cómo lo resolví', 275, 4)}
              <div className={s.caption}>Funciones destacadas{lock('features')}</div>
              {d.features.map((f, i) => {
                const update = (value: typeof f) =>
                  patch({ features: d.features.map((item, j) => (j === i ? value : item)) }, 'features')
                return (
                  <div key={i} className={s.feature}>
                    <div className={s.row}>
                      <input
                        aria-label={'Función ' + (i + 1)}
                        maxLength={80}
                        value={f.text}
                        onChange={(e) => update({ ...f, text: e.target.value })}
                      />
                      <button
                        aria-label="Quitar función"
                        onClick={() => patch({ features: d.features.filter((_, j) => i !== j) }, 'features')}
                      >
                        ×
                      </button>
                    </div>
                    <select
                      aria-label="Captura asociada"
                      value={f.imageId ?? ''}
                      onChange={(e) => update({ ...f, imageId: Number(e.target.value) || undefined })}
                    >
                      <option value="">Sin captura asociada</option>
                      {d.album.map((a, j) => (
                        <option key={a.id} value={a.id}>
                          {a.caption || 'Captura ' + (j + 1)}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              })}
              {d.features.length < 5 && (
                <button onClick={() => patch({ features: [...d.features, { text: '' }] }, 'features')}>
                  + Añadir función
                </button>
              )}
              {field('liveUrl', 'Web pública', 250)}
              <div className={s.row}>
                {(['status', 'periodStart', 'periodEnd'] as const).map((key, i) => (
                  <div key={key}>
                    <div className={s.caption}>
                      {['Estado', 'Inicio', 'Fin'][i]}
                      {lock(key)}
                    </div>
                    {i === 0 ? (
                      <select
                        aria-label="Estado"
                        value={d.status}
                        onChange={(e) => patch({ status: e.target.value }, key)}
                      >
                        {['', 'En producción', 'En desarrollo', 'Prototipo', 'Archivado'].map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        aria-label={i === 1 ? 'Inicio' : 'Fin'}
                        type="month"
                        value={d[key]}
                        onChange={(e) => patch({ [key]: e.target.value }, key)}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className={s.caption}>Tecnologías · se muestran seis{lock('techStack')}</div>
              <TechStackPicker value={d.techStack} onChange={(techStack) => patch({ techStack }, 'techStack')} />
            </>
          )}
          {tab === 1 && (
            <>
              <label>
                Portada del proyecto
                <input
                  key={coverId ?? 'upload'}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file && (file.size > 4000000 || badMedia(file.name))) {
                      e.target.value = ''
                      return void toast.error('Comprueba el nombre y el tamaño de la portada.')
                    }
                    setPreview(file ? URL.createObjectURL(file) : '')
                    if (file) setCoverId(undefined)
                    setCover(file)
                    setReviewed(false)
                  }}
                />
              </label>
              {cover && (
                <div>
                  <a href={preview} target="_blank" rel="noopener" className="text-amber-300">
                    Revisar portada completa ↗
                  </a>
                  <label>
                    <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
                    Portada revisada, sin datos privados
                  </label>
                </div>
              )}
              <Link className="text-sm text-amber-300" href="/admin/mockups" target="_blank" rel="noopener">
                Abrir el estudio de mockups ↗
              </Link>
              {p && (
                <AgentGallery
                  key={p.id+'-'+p.repoUrl}
                  id={p.id}
                  repoUrl={p.repoUrl===d.repoUrl ? d.repoUrl : ''}
                  guide={d.guide}
                  append={(items) => {
                    set((old) => ({ ...old, album: [...old.album, ...items] }))
                    router.refresh()
                  }}
                  cover={(file) => {
                    setCoverId(undefined)
                    setCover(file)
                    setPreview(URL.createObjectURL(file))
                    setReviewed(false)
                    toast.success('Portada preparada. Confirma su revisión antes de guardar.')
                  }}
                />
              )}
              <ProjectMedia
                coverUrl={coverUrl}
                savedCoverUrl={p?.coverUrl}
                chooseCover={(id) => {
                  setCover(undefined)
                  setPreview('')
                  setCoverId(id)
                  setReviewed(false)
                  toast.success('Portada seleccionada. Guarda para aplicar el cambio.')
                }}
                id={p?.id}
                assets={images}
                album={d.album}
                refresh={() => router.refresh()}
                change={(album) =>
                  patch({
                    album,
                    features: d.features.map((f) => ({
                      ...f,
                      imageId: album.some((a) => a.id === f.imageId) ? f.imageId : undefined,
                    })),
                  })
                }
              />
              <h3>Plan de capturas</h3>
              <p>Mockups horizontales en 16:9 · 2560 × 1440. El escritorio se captura a ventana completa y el móvil se mantiene en vertical.</p>
              {!d.guide.shots.length && (
                <p>Genera la ficha desde GitHub para obtener recomendaciones de pantallas y mockups.</p>
              )}
              {d.guide.shots.map((a, i) => (
                <details key={i}>
                  <summary>
                    {i + 1}. {a.caption} · {a.device}
                  </summary>
                  <p>{a.screen}</p>
                  <p>{a.prepare}</p>
                  <p>Oculta {a.avoid}</p>
                </details>
              ))}
              {d.guide.mockups.map((m, i) => (
                <p key={i}>
                  Mockup {i + 1} · {m}
                </p>
              ))}
            </>
          )}
          {tab === 2 && (
            <>
              <ProjectVideo projectId={p?.id} slug={p?.slug ?? d.slug} videoId={video?.id} beats={[]} />
              <h3>Guion para Claude</h3>
              {!d.guide.beats.length && (
                <p>
                  Esta es una plantilla básica. Genera el contenido desde GitHub para personalizar cada escena y su
                  locución.
                </p>
              )}
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(prompt)
                    toast.success('Guion copiado')
                  } catch {
                    toast.error('Selecciona el texto y cópialo manualmente.')
                  }
                }}
              >
                <IconCopy size={16} />
                Copiar prompt
              </button>
              <textarea
                aria-label="Prompt para Claude"
                rows={21}
                readOnly
                value={prompt}
                onFocus={(e) => e.target.select()}
              />
            </>
          )}
          {tab === 3 && (
            <>
              <h3>Contenido desde GitHub</h3>
              <label>
                Repositorio
                <select
                  disabled={generating}
                  value={repo?.url ?? ''}
                  onChange={(e) => {
                    patch({ repoUrl: e.target.value })
                    setProposal(undefined)
                  }}
                >
                  <option value="">Selecciona un repositorio</option>
                  {repositories.map((r) => (
                    <option key={r.id} value={r.url}>
                      {r.name}
                      {r.isPrivate ? ' · Privado' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <input
                disabled={generating}
                aria-label="URL de GitHub"
                placeholder="https://github.com/usuario/proyecto"
                value={d.repoUrl}
                onChange={(e) => {
                  patch({ repoUrl: e.target.value })
                  setProposal(undefined)
                }}
              />
              {repo?.isPrivate === false ? (
                <label>
                  <input
                    type="checkbox"
                    checked={d.showRepo}
                    onChange={(e) => patch({ showRepo: e.target.checked })}
                  />
                  Mostrar enlace a GitHub
                </label>
              ) : (
                <p>Solo se enlazan repositorios públicos verificados.</p>
              )}
              <label>
                Contexto para esta generación
                <textarea
                  rows={4}
                  disabled={generating}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Qué decisión tomaste y por qué. Usa ejemplos ficticios."
                />
              </label>
              <p>
                Se enviarán fragmentos del repositorio y tus notas a OpenAI. Usa material autorizado. Los campos
                que edites quedan protegidos con un candado.
              </p>
              <button className={s.primary} disabled={generating || !d.repoUrl} onClick={generate}>
                <IconSparkles size={16} />
                {phase || 'Generar propuesta'}
              </button>
              {generating && <button onClick={() => request.current?.abort()}>Cancelar generación</button>}
              {proposal && (
                <>
                  <h3>{proposal.title}</h3>
                  <p>{proposal.description}</p>
                  <p>{projectSummary(proposal.content).challenge}</p>
                  <p>{projectSummary(proposal.content).solution}</p>
                  {proposal.notices?.map((n, i) => (
                    <p key={i}>{n}</p>
                  ))}
                  <p>
                    {proposal.guide?.shots.length} capturas · {proposal.guide?.mockups.length} mockups ·{' '}
                    {proposal.guide?.beats.length} escenas
                  </p>
                  <button onClick={() => apply(proposal)}>Aplicar a campos sin candado</button>
                  <button onClick={() => setProposal(undefined)}>Descartar</button>
                </>
              )}
              {d.guide.generatedAt && (
                <p>
                  Última generación · {new Date(d.guide.generatedAt).toLocaleDateString('es-ES')} ·{' '}
                  {d.guide.category}
                  {repo?.pushedAt && repo.pushedAt > d.guide.generatedAt
                    ? ' · Hay cambios nuevos en el repositorio'
                    : ''}
                </p>
              )}
              {!!d.guide.sources.length && (
                <details>
                  <summary>Archivos consultados · {d.guide.sources.length}</summary>
                  {d.guide.sources.map((path) => (
                    <p key={path}>{path}</p>
                  ))}
                </details>
              )}
            </>
          )}
        </div>
      </aside>
      <ProjectPreview view={view} theme={theme} progress={showing ? phase || 'Propuesta · Sin aplicar' : ''} />
    </section>
  )
}
