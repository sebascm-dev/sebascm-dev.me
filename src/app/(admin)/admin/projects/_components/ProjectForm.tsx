'use client'

import { useEffect, useEffectEvent, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  IconDeviceImac,
  IconExternalLink,
  IconEye,
  IconLock,
  IconLockOpen,
  IconPencil,
  IconPhoto,
  IconPlus,
  IconSparkles,
  IconX,
} from '@tabler/icons-react'
import { Breadcrumb } from '@/components/admin/Breadcrumb'
import { SidebarToggle, useSidebar } from '@/components/admin/Sidebar'
import { problem } from '@/components/admin/old-version'
import { useUnsavedGuard } from '@/components/admin/useUnsavedGuard'
import { Button, Check, FileDrop, Pill, Status, Switch, buttonLook, cx, inputClass, labelClass, segmentedClass, tabsClass } from '@/components/admin/ui'
import { saveProject } from '@/app/actions/projects'
import { readProjectStream, type LiveCopy, type GenerateFromRepoResult } from '@/lib/project-stream'
import {
  authorNotes,
  editionFor,
  frameGuide,
  introduction,
  projectView,
  suggestImage,
  badMedia,
  type ProjectInput,
} from '@/lib/project-editor'
import { EDITOR_TABS, type EditorTab } from '@/lib/admin-checklist'
import { projectSummary } from '@/lib/public-project'
import { isProjectOfRepo } from '@/lib/project-repos'
import { plotTheme } from '@/lib/project-plot'
import { toast } from '@/lib/toast'
import { FilmPrompt } from './FilmPrompt'
import { ProjectVideo } from './ProjectVideo'
import { AgentGallery } from './AgentGallery'
import { ProjectMedia } from './ProjectMedia'
import { TechStackPicker } from './TechStackPicker'
import { Group } from './Group'
import { ProjectPreview } from './ProjectPreview'
import s from './editor.module.css'

type Props = {
  initialData: (ProjectInput & { id: number; published: boolean | null }) | null
  /** La pestaña que pide la dirección. */
  initialTab?: EditorTab
  source?: string
  repositories: { id: string; name: string; url: string; isPrivate: boolean; pushedAt?: string | null }[]
  recent: { slug: string; title: string; description: string | null }[]
}
const month = (v?: string | null) => v?.replace(/^(\d\d)-(\d{4})$/, '$2-$1') ?? ''
const TAB_LABELS: Record<EditorTab, string> = { ficha: 'Ficha', galeria: 'Galería', video: 'Vídeo', github: 'GitHub' }
const slugify = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export function ProjectForm({ initialData: p, initialTab, source, repositories, recent }: Props) {
  const router = useRouter()
  const sidebar = useSidebar()
  const [tab, setTab] = useState<EditorTab>(initialTab ?? (p ? 'ficha' : 'github'))
  const [pane, setPane] = useState<'edit' | 'preview'>('edit')
  const [pending, start] = useTransition()
  const [phase, setPhase] = useState('')
  const [live, setLive] = useState<LiveCopy>({})
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const generating = !!phase
  const [proposal, setProposal] = useState<GenerateFromRepoResult>()
  const [cover, setCover] = useState<File>()
  const [coverId, setCoverId] = useState<number>()
  const [savedCoverId, setSavedCoverId] = useState<number>()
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
  // La foto de lo último guardado: con ella se sabe si hay cambios pendientes.
  const [saved, setSaved] = useState(() => JSON.stringify(d))
  const dirty = JSON.stringify(d) !== saved || !!cover || coverId !== savedCoverId
  useUnsavedGuard(dirty && !pending)
  const openTab = (next: EditorTab) => {
    setTab(next)
    // La pestaña va en la dirección: al recargar o al volver se sigue donde se estaba.
    const query = new URLSearchParams(location.search)
    query.set('tab', next)
    history.replaceState(null, '', '?' + query)
  }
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
  const lock = (key: string) => {
    const locked = d.locks.includes(key)
    const label = locked ? 'Permitir que GitHub actualice este campo' : 'Proteger de la siguiente generación'
    return (
      <button
        type="button"
        className={s.lock}
        title={label}
        aria-label={label}
        aria-pressed={locked}
        onClick={() => patch({ locks: locked ? d.locks.filter((k) => k !== key) : [...d.locks, key] })}
      >
        {locked ? <IconLock size={15} /> : <IconLockOpen size={15} />}
      </button>
    )
  }
  const field = (
    key: 'title' | 'description' | 'challenge' | 'solution' | 'result' | 'liveUrl',
    label: string,
    max: number,
    lines = 1,
  ) => {
    const props = {
      id: 'project-' + key,
      className: inputClass,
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
          <label htmlFor={props.id}>{label}</label>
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
    patch({ ...values, guide: r.guide ? { ...frameGuide(r.guide), notes: d.guide.notes, answers: d.guide.answers } : d.guide, slug: d.slug || slugify(values.title || d.title) })
    setProposal(undefined)
    openTab('ficha')
  }
  // Primero las últimas preguntas; lo que ya respondiste antes se queda debajo para poder corregirlo.
  const answers = d.guide.answers ?? []
  const questions = [
    ...new Set([...((proposal?.guide ?? d.guide).questions ?? []), ...answers.map(({ question }) => question)]),
  ]
  const answered = answers.some(({ answer }) => answer.trim())
  const pendingQuestions = !!(proposal?.guide ?? d.guide).questions?.length
  const answerTo = (question: string) => answers.find((a) => a.question === question)?.answer ?? ''
  const setAnswer = (question: string, answer: string) =>
    patch({
      guide: {
        ...d.guide,
        answers: answers.some((a) => a.question === question)
          ? answers.map((a) => (a.question === question ? { question, answer } : a))
          : [...answers, { question, answer }],
      },
    })
  const showing = tab === 'github' && (generating || !!proposal)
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
        body: JSON.stringify({ repoUrl: d.repoUrl, notes: authorNotes(d.guide) }),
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
        if (e.type === 'done') {
          const { guide } = e.result
          // Pregunta una sola vez: con respuestas ya no insiste, aunque la IA devuelva más.
          setProposal(guide && answered ? { ...e.result, guide: { ...guide, questions: [] } } : e.result)
        }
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
  /** Por qué no se puede guardar todavía, si hay algo que lo impide. */
  const blocker = showing
    ? generating
      ? 'Generando la propuesta…'
      : 'Aplica o descarta la propuesta'
    : !d.title.trim()
      ? 'Falta el título'
      : cover && !reviewed
        ? 'Confirma la revisión de la portada'
        : ''
  const save = () =>
    start(async () => {
      const data = new FormData()
      if (p) data.set('id', String(p.id))
      const { version, challenge, solution, result, features, album, locks, guide, original, showRepo, ...fields } = d
      for (const [key, value] of Object.entries(fields)) data.set(key, String(value))
      data.set(
        'content',
        JSON.stringify({ version, challenge, solution, result, features, album, locks, guide, original, showRepo }),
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
        toast.success(d.published ? 'Guardado. Ya se ve en la web.' : 'Borrador guardado')
        setSaved(JSON.stringify(d))
        setSavedCoverId(coverId)
        setPreview('')
        setCover(undefined)
        setReviewed(false)
        if (!p) router.replace('/admin/projects/' + result.id)
        else router.refresh()
      } catch (error) {
        toast.error(problem(error, 'Error al guardar. Comprueba la conexión.'))
      }
    })
  const onSaveKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (event.repeat || pending) return
    if (blocker) toast.error(blocker)
    else save()
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => onSaveKey(event)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const counts: Partial<Record<EditorTab, number>> = { galeria: d.album.length, video: video ? 1 : 0 }

  return (
    <section
      aria-label="Editor de proyectos"
      className={s.studio}
      data-sidebar={sidebar?.open}
      data-pane={pane}
    >
      <header className={s.bar}>
        <SidebarToggle />
        <Breadcrumb title={d.title || 'Nueva ficha'} parent={{ href: '/admin/projects', label: 'Proyectos' }} />
        <div className="ml-auto flex shrink-0 items-center gap-3 lg:gap-4">
          <span role="status" className="max-md:hidden">
            {blocker && dirty ? (
              <Status tone="warn">{blocker}</Status>
            ) : dirty ? (
              <Status tone="warn">Cambios sin guardar</Status>
            ) : (
              p && <span className="text-[13px] text-faint">Todo guardado</span>
            )}
          </span>
          {p?.published && (
            <a
              href={'/proyectos/' + p.slug}
              target="_blank"
              rel="noopener"
              title="Ver en la web"
              aria-label="Ver en la web"
              {...buttonLook({ variant: 'ghost', square: true }, 'max-sm:hidden')}
            >
              <IconExternalLink size={16} aria-hidden="true" />
            </a>
          )}
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted">
            <span className="max-sm:sr-only">{d.published ? 'Visible en la web' : 'Borrador'}</span>
            <Switch checked={d.published} onChange={(e) => patch({ published: e.target.checked })} />
          </label>
          <Button
            variant={dirty || !p ? 'primary' : 'secondary'}
            disabled={!!blocker}
            pending={pending}
            title={blocker || 'Guardar (Ctrl S)'}
            onClick={save}
          >
            {pending ? 'Guardando…' : d.published && !p?.published ? 'Publicar' : 'Guardar'}
          </Button>
        </div>
      </header>

      <div className={s.tools}>
        <div className={cx(tabsClass, s.toolTabs)} role="tablist" aria-label="Partes de la ficha">
          {EDITOR_TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={'tab-' + name}
              aria-selected={tab === name}
              aria-controls="editor-panel"
              onClick={() => openTab(name)}
            >
              {TAB_LABELS[name]}
              {!!counts[name] && <span className="text-xs text-faint tabular-nums">{counts[name]}</span>}
            </button>
          ))}
        </div>
        <div key={tab} id="editor-panel" role="tabpanel" aria-labelledby={'tab-' + tab} className={s.scroll}>
          {tab === 'ficha' && (
            <>
              <Group title="Presentación">
                {field('title', 'Título', 80)}
                <label className="block">
                  <span className={labelClass}>Dirección de la ficha</span>
                  <span className="flex items-stretch">
                    <span className="flex shrink-0 items-center rounded-l-md border border-r-0 border-line bg-raised px-3 text-[13px] text-faint">
                      /proyectos/
                    </span>
                    <input
                      className={cx(inputClass, 'rounded-l-none')}
                      value={d.slug}
                      onChange={(e) => patch({ slug: e.target.value })}
                      placeholder="nombre-del-proyecto"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </span>
                </label>
                {field('description', 'Qué es, para quién y qué consigue', 210, 3)}
              </Group>

              <Group title="La historia">
                {field('challenge', 'El problema', 285, 4)}
                {field('solution', 'La solución', 285, 4)}
                {field('result', 'El resultado', 195, 3)}
              </Group>

              <Group title="Funciones destacadas" aside={lock('features')}>
                {d.features.map((f, i) => {
                  const update = (value: typeof f) =>
                    patch({ features: d.features.map((item, j) => (j === i ? value : item)) }, 'features')
                  return (
                    <div key={i} className={s.feature}>
                      <input
                        className={inputClass}
                        aria-label={'Función ' + (i + 1)}
                        placeholder="Qué puede hacer la persona que lo usa"
                        maxLength={80}
                        value={f.text}
                        onChange={(e) => update({ ...f, text: e.target.value })}
                      />
                      <Button
                        variant="ghost"
                        square
                        aria-label={'Quitar la función ' + (i + 1)}
                        onClick={() => patch({ features: d.features.filter((_, j) => i !== j) }, 'features')}
                      >
                        <IconX size={16} aria-hidden="true" />
                      </Button>
                      <select
                        className={inputClass}
                        aria-label={'Captura de la función ' + (i + 1)}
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
                  <Button
                    className="justify-self-start"
                    size="sm"
                    icon={<IconPlus size={15} aria-hidden="true" />}
                    onClick={() => patch({ features: [...d.features, { text: '' }] }, 'features')}
                  >
                    Añadir función
                  </Button>
                )}
              </Group>

              <Group title="Datos del proyecto">
                {field('liveUrl', 'Web pública', 250)}
                <div className={s.trio}>
                  {(['status', 'periodStart', 'periodEnd'] as const).map((key, i) => (
                    <div key={key}>
                      <div className={s.caption}>
                        <label htmlFor={'project-' + key}>{['Estado', 'Inicio', 'Fin'][i]}</label>
                        {lock(key)}
                      </div>
                      {i === 0 ? (
                        <select
                          id={'project-' + key}
                          className={inputClass}
                          value={d.status}
                          onChange={(e) => patch({ status: e.target.value }, key)}
                        >
                          {['', 'En producción', 'En desarrollo', 'Prototipo', 'Archivado'].map((option) => (
                            <option key={option} value={option}>
                              {option || 'Sin estado'}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={'project-' + key}
                          className={inputClass}
                          type="month"
                          value={d[key]}
                          onChange={(e) => patch({ [key]: e.target.value }, key)}
                        />
                      )}
                    </div>
                  ))}
                </div>
                <div>
                  <div className={s.caption}>
                    <label htmlFor="project-tech">Tecnologías</label>
                    <small>Se ven las seis primeras</small>
                    {lock('techStack')}
                  </div>
                  <TechStackPicker
                    id="project-tech"
                    value={d.techStack}
                    onChange={(techStack) => patch({ techStack }, 'techStack')}
                  />
                </div>
              </Group>
            </>
          )}

          {tab === 'galeria' && (
            <>
              <Group
                title="Portada"
                aside={
                  <Link href="/admin/mockups" target="_blank" rel="noopener" {...buttonLook({ variant: 'ghost', size: 'sm' }, '-mr-2.5')}>
                    <IconDeviceImac size={15} aria-hidden="true" />
                    Estudio de mockups
                  </Link>
                }
              >
                {coverUrl && (
                  <div className={s.cover}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={coverUrl} alt="Portada elegida" />
                  </div>
                )}
                <FileDrop
                  key={coverId ?? 'upload'}
                  icon={IconPhoto}
                  title={cover ? cover.name : coverUrl ? 'Cambiar la portada' : 'Subir una portada'}
                  hint="Arrastra una imagen o pulsa para elegirla · hasta 4 MB"
                  aria-label="Portada del proyecto"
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
                {cover && (
                  <div className={s.box}>
                    <Check checked={reviewed} onChange={(e) => setReviewed(e.target.checked)}>
                      Portada revisada, sin datos privados
                    </Check>
                    <a
                      href={preview}
                      target="_blank"
                      rel="noopener"
                      {...buttonLook({ size: 'sm' }, 'justify-self-start')}
                    >
                      Verla completa
                      <IconExternalLink size={14} aria-hidden="true" />
                    </a>
                  </div>
                )}
              </Group>

              {p && (
                <AgentGallery
                  key={p.id + '-' + p.repoUrl}
                  id={p.id}
                  repoUrl={p.repoUrl === d.repoUrl ? d.repoUrl : ''}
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

              <Group title="Plan de capturas">
                <p>
                  Mockups horizontales en 16:9 · 2560 × 1440. El escritorio se captura a ventana completa y el móvil se
                  mantiene en vertical.
                </p>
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
              </Group>
            </>
          )}

          {tab === 'video' && (
            <>
              <ProjectVideo projectId={p?.id} slug={p?.slug ?? d.slug} videoId={video?.id} beats={[]} />
              <FilmPrompt id={p?.id} repoUrl={p && p.repoUrl === d.repoUrl ? d.repoUrl : ''} guide={d.guide} />
            </>
          )}

          {tab === 'github' && (
            <>
              <Group title="Repositorio">
                <label className="block">
                  <span className={labelClass}>Elígelo de tu cuenta</span>
                  <select
                    className={inputClass}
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
                <label className="block">
                  <span className={labelClass}>O pega su dirección</span>
                  <input
                    className={inputClass}
                    disabled={generating}
                    aria-label="URL de GitHub"
                    placeholder="https://github.com/usuario/proyecto"
                    value={d.repoUrl}
                    onChange={(e) => {
                      patch({ repoUrl: e.target.value })
                      setProposal(undefined)
                    }}
                  />
                </label>
                {repo?.isPrivate === false ? (
                  <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px]">
                    Mostrar el enlace a GitHub en la ficha
                    <Switch checked={d.showRepo} onChange={(e) => patch({ showRepo: e.target.checked })} />
                  </label>
                ) : (
                  <p>Solo se enlazan repositorios públicos verificados.</p>
                )}
              </Group>

              <Group title="Escribir la ficha con IA">
                <label className="block">
                  <span className={labelClass}>Lo que el código no cuenta</span>
                  <textarea
                    className={inputClass}
                    rows={4}
                    disabled={generating}
                    value={d.guide.notes ?? ''}
                    onChange={(e) => patch({ guide: { ...d.guide, notes: e.target.value } })}
                    placeholder="Nombre comercial, cómo se trabajaba antes, qué se usa ya y qué ha cambiado. Sin datos de clientes reales."
                  />
                </label>
                {!!questions.length && (
                  <div className={s.box}>
                    <h3 className="font-medium">{pendingQuestions ? 'La IA te pregunta' : 'Lo que ya has respondido'}</h3>
                    <p>
                      {pendingQuestions
                        ? 'Responde las que sepas, con una frase basta, y vuelve a generar la ficha. Solo pregunta una vez y no se publica.'
                        : 'La ficha ya lo tiene en cuenta. Puedes corregirlo y volver a generarla. No se publica.'}
                    </p>
                    {questions.map((question) => (
                      <label key={question} className="block">
                        <span className={labelClass}>{question}</span>
                        <textarea
                          className={inputClass}
                          rows={2}
                          disabled={generating}
                          value={answerTo(question)}
                          onChange={(e) => setAnswer(question, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                )}
                <p>
                  Se enviarán fragmentos del repositorio y tus notas y respuestas a OpenAI. Usa material autorizado. Los campos que
                  edites quedan protegidos con un candado.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={proposal ? 'secondary' : 'primary'}
                    disabled={!d.repoUrl}
                    pending={generating}
                    onClick={generate}
                    icon={<IconSparkles size={16} aria-hidden="true" />}
                  >
                    {phase || (proposal ? 'Generar otra' : 'Generar propuesta')}
                  </Button>
                  {generating && (
                    <Button variant="ghost" onClick={() => request.current?.abort()}>
                      Cancelar generación
                    </Button>
                  )}
                </div>
                {proposal && (
                  <div className={s.box}>
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-medium">{proposal.title}</h3>
                      <Pill className="shrink-0">Propuesta</Pill>
                    </div>
                    <p>{proposal.description}</p>
                    <p>{projectSummary(proposal.content).challenge}</p>
                    <p>{projectSummary(proposal.content).solution}</p>
                    <p>{projectSummary(proposal.content).result}</p>
                    {proposal.notices?.map((n, i) => (
                      <p key={i}>{n}</p>
                    ))}
                    <p>
                      {proposal.guide?.shots.length} capturas · {proposal.guide?.mockups.length} mockups ·{' '}
                      {proposal.guide?.beats.length} escenas
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="primary" onClick={() => apply(proposal)}>
                        Aplicar a campos sin candado
                      </Button>
                      <Button variant="ghost" onClick={() => setProposal(undefined)}>
                        Descartar
                      </Button>
                    </div>
                  </div>
                )}
                {d.guide.generatedAt && (
                  <p>
                    Última generación · {new Date(d.guide.generatedAt).toLocaleDateString('es-ES')} · {d.guide.category}
                    {repo?.pushedAt && repo.pushedAt > d.guide.generatedAt ? ' · Hay cambios nuevos en el repositorio' : ''}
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
              </Group>
            </>
          )}
        </div>
      </div>

      <ProjectPreview view={view} theme={theme} progress={showing ? phase || 'Propuesta · Sin aplicar' : ''} />

      {/* En una pantalla estrecha se ve una cosa o la otra. */}
      <div className={s.panes}>
        <div className={segmentedClass} role="group" aria-label="Qué se ve">
          <button type="button" aria-pressed={pane === 'edit'} onClick={() => setPane('edit')}>
            <IconPencil size={15} aria-hidden="true" />
            Editar
          </button>
          <button type="button" aria-pressed={pane === 'preview'} onClick={() => setPane('preview')}>
            <IconEye size={15} aria-hidden="true" />
            Vista previa
          </button>
        </div>
      </div>
    </section>
  )
}
