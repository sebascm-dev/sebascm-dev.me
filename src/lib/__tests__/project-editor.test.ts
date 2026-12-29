import { describe, expect, it } from 'vitest'
import { editionFor, parseEdition, projectView, filmPrompt, safeShot, suggestImage } from '../project-editor'
import { publicProjectLink } from '../public-project'

it('actualiza el acceso de planes guardados conservando la composición completa', () => {
  const edition = editionFor({title:'Portal', slug:'portal'})
  edition.guide.shots.push({caption:'Acceso claro al portal desde ordenador',device:'ordenador',screen:'Abre la web sin sesión. Se muestra «Iniciar Sesión».',prepare:'Deja el formulario vacío.',avoid:'Recorta la imagen y el logotipo.'})
  const updated=editionFor({title:'Portal',slug:'portal',content:JSON.stringify(edition)}).guide.shots[0]
  expect(updated.screen).toContain('logotipo')
  expect(updated.prepare).toContain('1600 × 900')
  expect(updated.prepare).toContain('16:9')
  expect(updated.avoid).not.toContain('Recorta')
})

const project = {
  title: 'Reservas',
  slug: 'reservas',
  repoUrl: 'https://github.com/demo/privado',
  coverUrl: '/inicio.webp',
  images: [
    { id: 2, kind: 'content', key: 'admin.webp', url: '/admin.webp' },
    { id: 3, kind: 'mockup', key: 'turnos.webp', url: '/turnos.webp' },
    { id: 4, kind: 'video', key: 'demos/7/demo.mp4', url: '/privado.mp4' },
  ],
}
describe('separación entre guía y ficha pública', () => {
  it('muestra la portada una sola vez y conserva la función asociada', () => {
    const e = editionFor(project)
    e.album = [{ id: 3, caption: 'Horas libres' }]
    e.features = [{ text: 'Reservar', imageId: 3 }]
    const view = projectView({ ...project, coverUrl: '/turnos.webp' }, e, false)
    expect(view.media.filter((item) => item.src === '/turnos.webp')).toHaveLength(1)
    expect(view.features[0].index).toBe(0)
  })
  it('nunca publica notas, rutas del repositorio o material sin aprobar', () => {
    const e = editionFor({ ...project, content: '## Notas\ninterno' })
    e.guide.sources.push('src/private.ts')
    expect(parseEdition(JSON.stringify(e))).toEqual(e)
    expect(JSON.stringify(projectView(project, e, false))).not.toMatch(
      /privado|interno|private|admin.webp|turnos.webp/,
    )
    expect(projectView(project, e, true).repo).toBe(project.repoUrl)
    e.showRepo = false
    expect(projectView(project, e, true).repo).toBeUndefined()
  })
  it('enlaza las funciones a las imágenes visibles tras portada y vídeo', () => {
    const e = editionFor(project)
    e.album = [
      { id: 2, caption: 'Panel' },
      { id: 3, caption: 'Horas libres' },
    ]
    e.features = [{ text: 'Reservar', imageId: suggestImage('Reservar', e.album) }]
    const view = projectView(project, e, false)
    expect(view.media.map((m) => m.src)).toEqual(['/inicio.webp', '/api/project-video/reservas/4', '/turnos.webp'])
    expect(view.features[0].index).toBe(2)
  })
  it('evita pantallas internas en las instrucciones de edición', () => {
    const guide = editionFor(project).guide
    const shot = {
      device: 'móvil' as const,
      screen: 'Abrir dashboard',
      caption: 'Panel',
      prepare: 'Datos de demostración',
      avoid: 'Nombres',
    }
    expect(safeShot(shot)).toBe(false)
    guide.shots = [shot]
    guide.beats = ['Elegir día | Hay tres horarios libres.', 'Abrir dashboard | privado']
    const prompt = filmPrompt(project.title, '', guide)
    expect(prompt).not.toContain('dashboard')
    expect(prompt).toContain('Locución · Hay tres horarios libres.')
    expect(prompt).toContain('cursor')
  })
  it.each(['https://intranet.local', 'https://example.org/%61dmin', 'http://localhost', 'https://192.168.1.1'])(
    'omite %s',
    (url) => expect(publicProjectLink(url)).toBeUndefined(),
  )
})
