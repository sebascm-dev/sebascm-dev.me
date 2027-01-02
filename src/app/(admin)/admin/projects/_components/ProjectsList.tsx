'use client'

import { useState, useSyncExternalStore, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import {
  IconBrandGithub,
  IconDots,
  IconExternalLink,
  IconFolderCode,
  IconLayoutGrid,
  IconList,
  IconLock,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react'
import { deleteProject } from '@/app/actions/projects'
import { problem } from '@/components/admin/old-version'
import { Button, Card, CardTitle, EmptyState, Pill, SearchField, Status, buttonLook, cx, segmentedClass } from '@/components/admin/ui'
import { useConfirm } from '@/components/admin/ui/Confirm'
import { Menu, MenuItem, MenuLink } from '@/components/admin/ui/Menu'
import { toast } from '@/lib/toast'
import type { ProjectEntry, ProjectRepo } from '@/lib/project-repos'
import type { projects } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'
import { VisibleSwitch } from './VisibleSwitch'
import styles from './projects-list.module.css'

type Project = Pick<InferSelectModel<typeof projects>, 'id' | 'slug' | 'title' | 'published' | 'description' | 'coverUrl' | 'status' | 'techStack'>
type Filter = 'all' | 'live' | 'draft'
type View = 'grid' | 'list'

const VIEW_KEY = 'admin-projects-view'
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** La vista elegida se recuerda en este navegador. */
function useView() {
  const view = useSyncExternalStore<View>(
    (notify) => {
      window.addEventListener('storage', notify)
      return () => window.removeEventListener('storage', notify)
    },
    () => {
      try {
        return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'
      } catch {
        return 'grid'
      }
    },
    () => 'grid',
  )
  const setView = (next: View) => {
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      return
    }
    // El aviso del navegador solo llega a las otras pestañas.
    window.dispatchEvent(new Event('storage'))
  }
  return [view, setView] as const
}

function ProjectMenu({ project, repo }: { project: Project; repo?: ProjectRepo }) {
  const router = useRouter()
  const ask = useConfirm()
  const [isPending, startTransition] = useTransition()

  const remove = () =>
    ask({
      title: `¿Eliminar la ficha «${project.title}»?`,
      description:
        'Se borrarán los textos, la portada y toda su biblioteca, incluidos los mockups, las capturas y los vídeos. No se puede deshacer.\n\nEl repositorio de GitHub se conserva. Si solo quieres ocultarla, cancela y apaga su interruptor.',
      action: 'Eliminar ficha',
      danger: true,
      onConfirm: () =>
        startTransition(async () => {
          try {
            const result = await deleteProject(project.id)
            if (!result.success) return void toast.error(result.error ?? 'Error al borrar el proyecto.')
            // Con lo que hay que hacer: no se va hasta que se cierra.
            if (result.warning) toast.warning(result.warning, { duration: Infinity })
            else toast.success('Ficha eliminada.')
            router.refresh()
          } catch (error) {
            toast.error(problem(error, 'Error de conexión. Recarga la página antes de reintentar.'))
          }
        }),
    })

  return (
    <Menu
      label={`Opciones de ${project.title}`}
      trigger={<IconDots size={16} />}
      look={buttonLook({ variant: 'ghost', size: 'sm', square: true })}
    >
      <MenuLink href={`/admin/projects/${project.id}`} icon={IconPencil}>
        Editar la ficha
      </MenuLink>
      {project.published && (
        <MenuLink href={`/proyectos/${project.slug}`} icon={IconExternalLink} external>
          Ver en la web
        </MenuLink>
      )}
      {repo && (
        <MenuLink href={repo.url} icon={IconBrandGithub} external>
          Abrir en GitHub
        </MenuLink>
      )}
      <hr />
      <MenuItem icon={IconTrash} danger disabled={isPending} onClick={remove}>
        {isPending ? 'Eliminando…' : 'Eliminar ficha'}
      </MenuItem>
    </Menu>
  )
}

function ProjectItem({ project, repo, view }: { project: Project; repo?: ProjectRepo; view: View }) {
  // Precarga la ficha al acercarse a ella, sin lanzar una petición por cada una al abrir la lista.
  const [warm, setWarm] = useState(false)
  const live = !!project.published
  const heat = () => setWarm(true)
  return (
    <li className={styles.item}>
      <div className={styles.cover}>
        {project.coverUrl ? (
          <Image
            src={project.coverUrl}
            fill
            alt=""
            sizes={view === 'list' ? '128px' : '(max-width: 700px) 100vw, 460px'}
            className="object-cover"
          />
        ) : (
          <IconFolderCode size={view === 'list' ? 20 : 32} aria-hidden="true" />
        )}
      </div>
      <div className={styles.text}>
        <h3>
          {/* El enlace cubre la tarjeta entera; el interruptor y el menú quedan por encima. */}
          <Link
            href={`/admin/projects/${project.id}`}
            prefetch={warm}
            onMouseEnter={heat}
            onFocus={heat}
            onPointerDown={heat}
            className={styles.link}
          >
            {project.title}
          </Link>
        </h3>
        <p>{project.description || 'Sin descripción'}</p>
      </div>
      <div className={styles.repo}>
        {repo ? (
          <Pill title={repo.isPrivate ? 'Repositorio privado' : 'Repositorio público'}>
            {repo.isPrivate ? <IconLock size={12} aria-label="Privado" /> : <IconBrandGithub size={13} aria-hidden="true" />}
            <span className="truncate" translate="no">
              {repo.name}
            </span>
          </Pill>
        ) : (
          <Pill>Sin repositorio</Pill>
        )}
        {project.status && <Pill>{project.status}</Pill>}
      </div>
      <div className={styles.controls}>
        <Status tone={live ? 'ok' : 'idle'}>{live ? 'Publicada' : 'Borrador'}</Status>
        <span className="ml-auto flex items-center gap-3">
          {repo && <VisibleSwitch repoId={repo.id} name={project.title} visible={live} />}
          <ProjectMenu project={project} repo={repo} />
        </span>
      </div>
    </li>
  )
}

function ImportRepos({ repos, failed }: { repos: ProjectRepo[]; failed: boolean }) {
  const [query, setQuery] = useState('')
  const found = repos.filter((repo) => plain(repo.name).includes(plain(query.trim())))
  return (
    <Card aria-labelledby="import-title" className="xl:sticky xl:top-[5.5rem]">
      <CardTitle id="import-title" icon={IconBrandGithub} aside={!failed && <Pill>{repos.length}</Pill>}>
        Crear desde GitHub
      </CardTitle>
      {failed ? (
        <p role="alert" className="p-5 text-sm text-muted">
          No se pudo cargar GitHub. Recarga la página para ver los repositorios.
        </p>
      ) : !repos.length ? (
        <p className="p-5 text-sm text-muted">Todos tus repositorios tienen ya su ficha.</p>
      ) : (
        <>
          <div className="p-3">
            <SearchField
              aria-label="Buscar un repositorio"
              placeholder="Buscar un repositorio…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <ul className="scrollbar-thin max-h-[min(560px,60dvh)] divide-y divide-line-soft overflow-y-auto border-t border-line">
            {found.map((repo) => (
              <li key={repo.id} className="flex items-center gap-3 py-2.5 pr-3 pl-4 sm:pl-5">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate" translate="no">
                    {repo.name}
                  </span>
                  {repo.isPrivate && <IconLock size={13} className="shrink-0 text-faint" aria-label="Privado" />}
                </span>
                <Link
                  href={`/admin/projects/new?repo=${encodeURIComponent(repo.url)}`}
                  aria-label={`Crear la ficha de ${repo.name}`}
                  prefetch={false}
                  {...buttonLook({ size: 'sm' })}
                >
                  Crear ficha
                </Link>
              </li>
            ))}
          </ul>
          {!found.length && <p className="border-t border-line p-5 text-sm text-muted">Ningún repositorio se llama así.</p>}
        </>
      )}
    </Card>
  )
}

export function ProjectsList({ entries, githubFailed }: { entries: ProjectEntry<Project>[]; githubFailed: boolean }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useView()

  const cards = entries.flatMap(({ key, repo, project }) => (project ? [{ key, repo, project }] : []))
  const available = entries.flatMap(({ repo, project }) => (repo && !project ? [repo] : []))
  const live = cards.filter(({ project }) => project.published).length
  const filters: [Filter, string, number][] = [
    ['all', 'Todas', cards.length],
    ['live', 'Publicadas', live],
    ['draft', 'Borradores', cards.length - live],
  ]
  const shown = cards.filter(({ repo, project }) => {
    if (filter !== 'all' && (filter === 'live') !== !!project.published) return false
    const text = [project.title, project.description, project.status, repo?.name, ...(project.techStack ?? [])].join(' ')
    return plain(text).includes(plain(query.trim()))
  })
  const clean = () => {
    setQuery('')
    setFilter('all')
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
      <section aria-label="Fichas" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <SearchField
            className="min-w-52 flex-1"
            aria-label="Buscar una ficha"
            placeholder="Buscar por nombre, tecnología o repositorio…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className={cx(segmentedClass, 'max-sm:flex-1')} role="group" aria-label="Estado">
            {filters.map(([key, label, count]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
                <span className="text-xs text-faint tabular-nums">{count}</span>
              </button>
            ))}
          </div>
          <div className={cx(segmentedClass, 'max-sm:hidden')} role="group" aria-label="Vista">
            <button type="button" aria-pressed={view === 'grid'} aria-label="Ver en cuadrícula" title="Cuadrícula" onClick={() => setView('grid')}>
              <IconLayoutGrid size={16} />
            </button>
            <button type="button" aria-pressed={view === 'list'} aria-label="Ver en lista" title="Lista" onClick={() => setView('list')}>
              <IconList size={16} />
            </button>
          </div>
        </div>

        {shown.length ? (
          <ul className={styles.items} data-view={view}>
            {shown.map(({ key, repo, project }) => (
              <ProjectItem key={key} project={project} repo={repo} view={view} />
            ))}
            {view === 'grid' && filter === 'all' && !query && (
              <li className={styles.add}>
                <Link href="/admin/projects/new">
                  <IconPlus size={20} aria-hidden="true" />
                  Nueva ficha
                </Link>
              </li>
            )}
          </ul>
        ) : (
          <Card>
            {cards.length ? (
              <EmptyState icon={IconSearch} title="Ninguna ficha coincide" action={<Button onClick={clean}>Quitar los filtros</Button>}>
                Prueba con otra palabra o cambia el estado.
              </EmptyState>
            ) : (
              <EmptyState
                icon={IconFolderCode}
                title="Todavía no hay fichas"
                action={
                  <Link href="/admin/projects/new" {...buttonLook({ variant: 'primary' })}>
                    Crear la primera
                  </Link>
                }
              >
                Cada ficha es un proyecto de tu portfolio. Puedes generarla a partir de un repositorio.
              </EmptyState>
            )}
          </Card>
        )}
      </section>
      <ImportRepos repos={available} failed={githubFailed} />
    </div>
  )
}
