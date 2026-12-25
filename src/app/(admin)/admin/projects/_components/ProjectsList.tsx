'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { IconPlus, IconTrash, IconFolderCode, IconPencil, IconLock } from '@tabler/icons-react'
import { deleteProject, setRepoVisible } from '@/app/actions/projects'
import { toast } from '@/lib/toast'
import type { ProjectEntry, ProjectRepo } from '@/lib/project-repos'
import type { projects } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'

type Project = InferSelectModel<typeof projects>

function DeleteButton({ id, title }: { id: number; title: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleDelete = () => {
    if (!confirm(`¿Borrar la ficha de "${title}"? Se pierden sus textos y sus imágenes. El repositorio de GitHub no se toca.`)) return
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
    <button
      type="button"
      onClick={handleDelete}
      disabled={isPending}
      className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#1a1a1a] px-2.5 py-1.5 text-xs text-gray-400 hover:text-red-400 hover:border-red-400/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <IconTrash size={13} />
      {isPending ? 'Borrando…' : 'Borrar'}
    </button>
  )
}

/** Muestra u oculta el proyecto en la web; la primera vez le crea la ficha */
function VisibleSwitch({ repo, name, visible }: { repo: ProjectRepo; name: string; visible: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  // Mientras se guarda ya se enseña el estado nuevo
  const checked = isPending ? !visible : visible

  const toggle = () => {
    startTransition(async () => {
      const result = await setRepoVisible(repo.id, !visible)
      if (result.success) {
        toast.success(visible ? `"${name}" ya no se ve en la web.` : `"${name}" ya se ve en la web. Edítalo para completar su ficha.`)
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
      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22d3ee] disabled:cursor-wait ${checked ? 'border-[#22d3ee] bg-[#22d3ee]' : 'border-[#333] bg-[#1a1a1a]'}`}
    >
      <span aria-hidden="true" className={`absolute left-[3px] top-[3px] size-4 rounded-full transition-transform ${checked ? 'translate-x-5 bg-white' : 'bg-gray-500'}`} />
    </button>
  )
}

export function ProjectsList({ entries, githubFailed }: { entries: ProjectEntry<Project>[]; githubFailed: boolean }) {
  // Precarga la ficha concreta al pasar el ratón o enfocar "Editar" (sin disparar N peticiones al abrir la lista)
  const [warmProjectId, setWarmProjectId] = useState<number | null>(null)
  const visibleCount = entries.filter(({ project }) => project?.published).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest font-[var(--font-fira-code)]">
            {visibleCount} de {entries.length} visibles en la web
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Al activar un repositorio sale en la portada y en la gráfica, y ya puedes editar su ficha. Si es privado, su nombre y su actividad pasan a ser públicos.
          </p>
        </div>
        <Link
          href="/admin/projects/new"
          prefetch
          title="Para proyectos que no están en GitHub"
          className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-[#22d3ee] text-black text-sm font-semibold rounded-lg hover:bg-[#06b6d4] transition-colors"
        >
          <IconPlus size={16} />
          Nuevo proyecto
        </Link>
      </div>

      {githubFailed && (
        <p role="alert" className="text-sm text-amber-300">
          No se pudo cargar GitHub: solo aparecen los proyectos que ya tienen ficha. Recarga la página para ver el resto.
        </p>
      )}

      {entries.length === 0 ? (
        <div className="bg-[#0d0d0d] border border-[#1a1a1a] rounded-xl p-12 text-center flex flex-col items-center gap-3">
          <IconFolderCode size={32} className="text-gray-700" />
          <p className="text-gray-500 text-sm">Todavía no hay proyectos.</p>
        </div>
      ) : (
        <ul className="bg-[#0d0d0d] border border-[#1a1a1a] rounded-xl overflow-hidden divide-y divide-[#1a1a1a]">
          {entries.map(({ key, repo, project }) => {
            const visible = Boolean(project?.published)
            const name = project?.title ?? repo!.name
            return (
              <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 hover:bg-[#111] transition-colors">
                <div className={`shrink-0 w-16 h-10 rounded-md overflow-hidden bg-[#111] border relative transition ${visible ? 'border-[#22d3ee]/40' : 'border-[#1a1a1a] grayscale opacity-50'}`}>
                  {project?.coverUrl ? (
                    <Image src={project.coverUrl} alt="" fill sizes="64px" className="object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <IconFolderCode size={14} className={visible ? 'text-[#22d3ee]' : 'text-gray-600'} />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-40">
                  <div className="flex items-center gap-2">
                    <span className={`font-mono font-medium truncate ${visible ? 'text-white' : 'text-gray-500'}`}>{name}</span>
                    {repo?.isPrivate && (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-gray-500">
                        <IconLock size={12} aria-hidden="true" />Privado
                      </span>
                    )}
                    {!repo && !visible && (
                      <span className="shrink-0 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#1a1a1a] text-gray-500 border border-[#262626]">
                        Borrador
                      </span>
                    )}
                  </div>
                  {project && (
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {project.description || 'Sin descripción: edítalo para completar su ficha.'}
                    </p>
                  )}
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {project && (
                    <>
                      <Link
                        href={`/admin/projects/${project.id}`}
                        prefetch={warmProjectId === project.id ? true : false}
                        onMouseEnter={() => setWarmProjectId(project.id)}
                        onFocus={() => setWarmProjectId(project.id)}
                        onPointerDown={() => setWarmProjectId(project.id)}
                        className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[#1a1a1a] px-2.5 py-1.5 text-xs text-gray-300 hover:text-white hover:border-[#22d3ee]/50 transition-colors"
                      >
                        <IconPencil size={13} />
                        Editar
                      </Link>
                      <DeleteButton id={project.id} title={project.title} />
                    </>
                  )}
                  {repo && <VisibleSwitch repo={repo} name={name} visible={visible} />}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
