import { describe, expect, it } from 'vitest'
import { pendingTasks, projectTask } from '../admin-checklist'
import { editionFor } from '../project-editor'

const edition = editionFor({ title: 'Reservas', slug: 'reservas' })
const complete = {
  id: 7,
  title: 'Reservas',
  published: true,
  description: 'Citas sin llamadas.',
  coverUrl: '/portada.webp',
  content: JSON.stringify({ ...edition, challenge: 'Muchas llamadas.', solution: 'Una agenda.', album: [{ id: 2, caption: 'Agenda' }] }),
}
const profile = { bio: 'Hago webs.', cvUrl: '/cv.pdf', jobTitle: 'Desarrollo' }

describe('projectTask', () => {
  it('no pide nada a una ficha completa y publicada', () => {
    expect(projectTask(complete)).toBeNull()
  })

  it('a la completa sin publicar solo le queda publicarse', () => {
    expect(projectTask({ ...complete, published: false })).toMatchObject({ ready: true, missing: [], href: '/admin/projects/7?tab=ficha' })
  })

  it('lleva a la pestaña de lo primero que falta', () => {
    expect(projectTask({ ...complete, coverUrl: null })).toMatchObject({ missing: ['portada'], href: '/admin/projects/7?tab=galeria' })
    expect(projectTask({ ...complete, description: '  ', coverUrl: null })).toMatchObject({
      missing: ['descripción', 'portada'],
      href: '/admin/projects/7?tab=ficha',
    })
  })

  it('no exige reto y solución a una ficha anterior al editor', () => {
    expect(projectTask({ ...complete, content: '## Notas' })?.missing).toEqual(['galería'])
  })
})

describe('pendingTasks', () => {
  it('pone delante lo que ya está a la vista y el perfil al final', () => {
    const tasks = pendingTasks(
      [
        { ...complete, id: 1, published: false },
        { ...complete, id: 2, coverUrl: null },
      ],
      { ...profile, bio: ' ', cvUrl: null },
    )
    expect(tasks.map(({ key }) => key)).toEqual(['project-2', 'project-1', 'profile'])
    expect(tasks[2].missing).toEqual(['biografía', 'CV'])
  })

  it('se queda vacía cuando no falta nada', () => {
    expect(pendingTasks([complete], profile)).toEqual([])
  })
})
