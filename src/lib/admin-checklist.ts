// Lo que le falta a la web para estar completa, sacado de los datos que ya hay.

import { parseEdition } from './project-editor'

/** Las pestañas del editor, tal y como van en la dirección. */
export const EDITOR_TABS = ['ficha', 'galeria', 'video', 'github'] as const
export type EditorTab = (typeof EDITOR_TABS)[number]

interface ChecklistProject {
  id: number
  title: string
  published: boolean | null
  description: string | null
  coverUrl: string | null
  content: string | null
}

interface ChecklistProfile {
  bio: string | null
  cvUrl: string | null
  jobTitle: string | null
}

export interface PendingTask {
  key: string
  title: string
  /** Qué falta, en pocas palabras. */
  missing: string[]
  href: string
  /** No falta nada: solo queda publicarla. */
  ready?: boolean
}

const projectHref = (id: number, tab: EditorTab) => `/admin/projects/${id}?tab=${tab}`

export function projectTask(project: ChecklistProject): PendingTask | null {
  const { id, title, published, description, coverUrl, content } = project
  const edition = parseEdition(content)
  const gaps: [string, EditorTab][] = []
  if (!description?.trim()) gaps.push(['descripción', 'ficha'])
  if (edition && !(edition.challenge.trim() && edition.solution.trim())) gaps.push(['problema y solución', 'ficha'])
  if (!coverUrl) gaps.push(['portada', 'galeria'])
  if (!edition?.album.length) gaps.push(['galería', 'galeria'])

  const task = { key: `project-${id}`, title }
  if (gaps.length) return { ...task, missing: gaps.map(([name]) => name), href: projectHref(id, gaps[0][1]) }
  return published ? null : { ...task, missing: [], ready: true, href: projectHref(id, 'ficha') }
}

export function pendingTasks(projects: ChecklistProject[], profile: ChecklistProfile | null): PendingTask[] {
  const missing = [
    !profile?.jobTitle?.trim() && 'puesto',
    !profile?.bio?.trim() && 'biografía',
    !profile?.cvUrl && 'CV',
  ].filter((gap) => gap !== false)

  return [
    // Primero lo que ya está a la vista de todos.
    ...projects.toSorted((a, b) => Number(!!b.published) - Number(!!a.published)).map(projectTask),
    missing.length ? { key: 'profile', title: 'Tu perfil', missing, href: '/admin/profile' } : null,
  ].filter((task) => task !== null)
}
