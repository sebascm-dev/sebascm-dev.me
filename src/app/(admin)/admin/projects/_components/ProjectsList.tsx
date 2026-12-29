'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { IconPlus, IconTrash, IconFolderCode, IconPencil, IconLock } from '@tabler/icons-react'
import { SidebarToggle, useSidebar } from '@/components/admin/Sidebar'
import s from './editor.module.css'
import styles from './projects-list.module.css'
import { deleteProject, setRepoVisible } from '@/app/actions/projects'
import { toast } from '@/lib/toast'
import type { ProjectEntry, ProjectRepo } from '@/lib/project-repos'
import type { projects } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'

type Project = Pick<InferSelectModel<typeof projects>, 'id' | 'title' | 'published' | 'description' | 'coverUrl'>

function DeleteButton({ id, title }: { id: number; title: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleDelete = () => {
    if (
      !confirm(
        `¿Eliminar la ficha «${title}»?\n\nSe borrarán los textos, la portada y toda su biblioteca, incluidos los mockups, las capturas y los vídeos. Esta acción no se puede deshacer.\n\nEl repositorio de GitHub se conserva. Si solo quieres ocultarla, cancela y desactiva en el editor «Visible en la web».`,
      )
    )
      return
    startTransition(async () => {
      const result = await deleteProject(id)
      if (result.success) {
        toast.success('Proyecto borrado.')
        router.refresh()
      } else {
        toast.error(result.error ?? 'Error al borrar el proyecto.')
      }
    })
  }

  return (
    <button type="button" onClick={handleDelete} disabled={isPending} className={styles.remove}>
      <IconTrash size={13} />
      {isPending ? 'Eliminando…' : 'Eliminar ficha'}
    </button>
  )
}

function VisibleSwitch({ repo, name, visible }: { repo: ProjectRepo; name: string; visible: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  // Mientras se guarda ya se enseña el estado nuevo
  const checked = isPending ? !visible : visible

  const toggle = () => {
    startTransition(async () => {
      const result = await setRepoVisible(repo.id, !visible)
      if (result.success) {
        toast.success(
          visible
            ? `"${name}" ya no se ve en la web.`
            : `"${name}" ya se ve en la web. Edítalo para completar su ficha.`,
        )
        router.refresh()
      } else {
        toast.error(result.error ?? 'No se pudo cambiar la visibilidad.')
      }
    })
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`Mostrar ${name} en la web`}
      onClick={toggle}
      disabled={isPending}
      className={styles.visibility}
    >
      <span aria-hidden="true" /> Visible en la web
    </button>
  )
}

export function ProjectsList({
  entries,
  githubFailed,
}: {
  entries: ProjectEntry<Project>[]
  githubFailed: boolean
}) {
  // Precarga la ficha concreta al pasar el ratón o enfocar "Editar" (sin disparar N peticiones al abrir la lista)
  const [warmProjectId, setWarmProjectId] = useState<number | null>(null)
  const sidebar = useSidebar()
  const cards = entries.filter((entry) => entry.project)
  const available = entries.filter((entry) => !entry.project && entry.repo)
  const published = cards.filter((entry) => entry.project?.published).length
  return (
    <section
      className={`${s.studio} ${styles.list}`}
      data-sidebar={sidebar?.open ?? false}
      aria-label="Gestión de proyectos"
    >
      <header className={s.bar}>
        <SidebarToggle />
        <h1>Proyectos</h1>
        <Link href="/admin/projects/new" className={s.primary}>
          <IconPlus size={16} />
          Nuevo proyecto
        </Link>
      </header>
      <div className={styles.workspace}>
        <section className={styles.panel}>
          <div className={styles.heading}>
            <h2>Fichas</h2>
            <span>
              {published} de {cards.length} en la web
            </span>
          </div>
          <ul className={styles.cards}>
            {cards.map(({ key, repo, project }) => {
              if (!project) return null
              return (
                <li key={key}>
                  <Link
                    className={styles.edit}
                    href={`/admin/projects/${project.id}`}
                    prefetch={warmProjectId === project.id}
                    onMouseEnter={() => setWarmProjectId(project.id)}
                    onFocus={() => setWarmProjectId(project.id)}
                    onPointerDown={() => setWarmProjectId(project.id)}
                  >
                    <div className={styles.cover}>
                      {project.coverUrl ? (
                        <Image
                          src={project.coverUrl}
                          fill
                          alt=""
                          sizes="(max-width: 700px) 100vw, 460px"
                          className="object-cover"
                        />
                      ) : (
                        <IconFolderCode size={36} />
                      )}
                      <span data-live={!!project.published}>{project.published ? 'Publicada' : 'Borrador'}</span>
                    </div>
                    <div className={styles.title}>
                      <h3>{project.title}</h3>
                      <span>
                        <IconPencil size={14} />
                        Editar
                      </span>
                    </div>
                    <p>{project.description || 'Sin descripción'}</p>
                    {repo && (
                      <small>
                        {repo.isPrivate && <IconLock size={13} />}
                        {repo.name} · {repo.isPrivate ? 'Repositorio privado' : 'Repositorio público'}
                      </small>
                    )}
                  </Link>
                  <footer>
                    {repo && <VisibleSwitch repo={repo} name={project.title} visible={!!project.published} />}
                    <DeleteButton id={project.id} title={project.title} />
                  </footer>
                </li>
              )
            })}
          </ul>
          {!cards.length && <p>Todavía no hay fichas. Crea un proyecto o elige un repositorio de GitHub.</p>}
        </section>
        <section className={styles.panel}>
          <div className={styles.heading}>
            <h2>GitHub</h2>
            {!githubFailed && <span>{available.length} sin ficha</span>}
          </div>
          {githubFailed ? (
            <p role="alert">No se pudo cargar GitHub. Recarga la página para ver los repositorios.</p>
          ) : available.length ? (
            <ul className={styles.repos}>
              {available.map(
                ({ key, repo }) =>
                  repo && (
                    <li key={key}>
                      <div>
                        <h3>{repo.name}</h3>
                        <small>
                          {repo.isPrivate ? (
                            <>
                              <IconLock size={12} />
                              Privado
                            </>
                          ) : (
                            'Público'
                          )}
                        </small>
                      </div>
                      <Link href={`/admin/projects/new?repo=${encodeURIComponent(repo.url)}`}>
                        <IconPlus size={14} />
                        Crear ficha
                      </Link>
                    </li>
                  ),
              )}
            </ul>
          ) : (
            <p>No quedan repositorios sin ficha.</p>
          )}
        </section>
      </div>
    </section>
  )
}
