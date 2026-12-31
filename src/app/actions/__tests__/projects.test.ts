import { beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { uploadFile } from '@/lib/r2'

const { saved, stored, transaction, deleteFiles, removeProject } = vi.hoisted(() => ({
  transaction: vi.fn(),
  deleteFiles: vi.fn(async (): Promise<string[]> => []),
  removeProject: vi.fn(async () => {}),
  saved: [] as Record<string, unknown>[],
  stored: [] as Record<string, unknown>[],
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (load: unknown) => load,
}))
vi.mock('@/lib/auth', () => ({ getAdminUser: async () => ({ id: 'admin' }) }))
vi.mock('@/lib/r2', () => ({
  uploadFile: vi.fn(async (_: Buffer, key: string) => ({ url: `https://r2/${key}`, key })),
  deleteFile: vi.fn(),
  deleteFiles,
}))
vi.mock('@/lib/db', () => ({
  db: {
    transaction,
    query: {
      projects: {
        findFirst: async () => ({ id: 7, slug: 'fisio', coverKey: 'proyectos/fisio/portada.webp', images: [{ id: 3, key: 'foto.webp', url: '/foto.webp', kind: 'content' }] }),
      },
    },
    $count: async () => 0,
    delete: () => ({ where: removeProject }),
    update: () => ({ set: (values: Record<string, unknown>) => ({ where: async () => void saved.push(values) }) }),
    insert: () => ({ values: async (values: Record<string, unknown>) => void stored.push(values) }),
  },
}))
vi.mock('@/lib/github/detect-stack', () => ({}))
vi.mock('@/lib/github/queries', () => ({}))
vi.mock('@/lib/ai/generate-project-brief', () => ({}))

import { editionFor } from '@/lib/project-editor'
import { deleteLibraryImages, deleteProject, saveProject, uploadReviewedImage, uploadVideoPart } from '../projects'

const form = (extra: Record<string, string | File>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries({
    id: '7',
    title: 'App Fisio',
    slug: 'fisio',
    techStack: '',
    ...extra,
  }))
    data.append(key, value)
  return data
}

beforeEach(() => {
  saved.length = 0
  stored.length = 0
})

describe('revisión de la ficha', () => {
  it('conserva los bytes del WebP QHD sin metadatos', async () => {
    const bytes = await sharp({ create: { width: 2560, height: 1440, channels: 3, background: '#357aba' } })
      .webp({ quality: 94, smartSubsample: true }).toBuffer()
    const cover = new File([new Uint8Array(bytes)], 'gallery.webp', { type: 'image/webp' })
    const data = form({ cover, content: JSON.stringify(edition), reviewed: 'true' })
    expect((await saveProject({ success: false }, data)).success).toBe(true)
    expect(vi.mocked(uploadFile).mock.calls.at(-1)?.[0]).toEqual(bytes)
  })
  it('solo acepta portadas de la biblioteca del proyecto', async () => {
    const content = JSON.stringify(edition)
    expect((await saveProject({ success: false }, form({ content, coverId: '4' }))).success).toBe(false)
    expect((await saveProject({ success: false }, form({ content, coverId: '3' }))).success).toBe(true)
    expect(saved[0]).toMatchObject({ coverKey: 'foto.webp', coverUrl: '/foto.webp' })
  })
  const edition = editionFor({ slug: 'fisio', title: 'Fisio', content: '## El reto\nReservar' })
  it('conserva el original y guarda solo las referencias seleccionadas', async () => {
    const content = JSON.stringify({ ...edition, album: [{ id: 3, caption: 'Día de la cita' }] })
    expect(await saveProject({ success: false }, form({ content }))).toEqual({ success: true, id: 7 })
    expect(saved.at(-1)).toMatchObject({ content })
    expect(stored).toEqual([])
  })
  it.each([
    [42, 'Otra imagen'],
    [3, 'Panel de administración'],
  ])('rechaza una referencia ajena o interna %i', async (id, caption) => {
    const content = JSON.stringify({ ...edition, album: [{ id, caption }] })
    expect((await saveProject({ success: false }, form({ content }))).success).toBe(false)
    expect(saved).toHaveLength(0)
  })
  it('rechaza datos privados al publicar', async () => {
    const content = JSON.stringify({ ...edition, solution: 'Escribe a test@example.org' })
    expect((await saveProject({ success: false }, form({ content, published: 'true' }))).success).toBe(false)
    expect(saved).toHaveLength(0)
  })
  it('no sube archivos sin revisar', async () => {
    const file = new File(['foto'], 'captura.webp', { type: 'image/webp' })
    expect((await uploadReviewedImage(7, 'content', form({ file }))).error).toBeTruthy()
    expect(stored).toHaveLength(0)
  })
  it('comprueba el proyecto y la cabecera del primer fragmento', async () => {
    const key = 'demos/7/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.mp4'
    const data = form({ file: new File(['foto'], 'video.mp4'), reviewed: 'true' })
    await expect(uploadVideoPart(8, key, 0, data)).rejects.toThrow('autorizada')
    await expect(uploadVideoPart(7, key, 0, data)).rejects.toThrow('Formato')
    await expect(
      uploadVideoPart(7, key, 0, form({ file: new File(['0000ftyp'], 'video.mp4'), reviewed: 'true' })),
    ).resolves.toBeUndefined()
  })
})

describe('borrado de la biblioteca', () => {
  beforeEach(() => {
    deleteFiles.mockClear()
    const content = JSON.stringify({
      ...editionFor({ title: 'Citas', slug: 'citas' }),
      album: [{ id: 2, caption: 'Fecha' }, { id: 3, caption: 'Hora' }],
      features: [{ text: 'Reservar', imageId: 2 }],
    })
    transaction.mockImplementation(run => run({
      select: () => ({ from: () => ({ where: () => ({ for: () => [{ slug: 'citas', content }] }) }) }),
      delete: () => ({ where: () => ({ returning: () => [{ key: 'fecha.webp' }] }) }),
      update: () => ({ set: (data: Record<string, unknown>) => ({ where: () => saved.push(data) }) }),
    }))
  })
  it('limpia las referencias sin borrar la función ni otras capturas', async () => {
    expect((await deleteLibraryImages(7,[2,2])).success).toBe(true)
    expect(deleteFiles).toHaveBeenCalledExactlyOnceWith(['fecha.webp'])
    expect(JSON.parse(String(saved[0].content))).toMatchObject({
      album:[{id:3,caption:'Hora'}],
      features:[{text:'Reservar'}],
    })
    expect(saved[0].content).not.toContain('imageId')
  })
  it('no borra en R2 si el lote no corresponde al proyecto completo', async () => {
    const error = vi.spyOn(console,'error').mockImplementation(()=>{})
    try {
      expect((await deleteLibraryImages(7,[2,99])).success).toBe(false)
      expect(deleteFiles).not.toHaveBeenCalled()
      expect(saved).toHaveLength(0)
    } finally { error.mockRestore() }
  })
})

describe('borrado de una ficha', () => {
  const files = ['foto.webp', 'proyectos/fisio/portada.webp']
  beforeEach(() => {
    deleteFiles.mockClear()
    removeProject.mockClear()
  })
  it('borra la ficha y después todos sus archivos', async () => {
    expect(await deleteProject(7)).toEqual({ success: true })
    expect(deleteFiles).toHaveBeenCalledExactlyOnceWith(files)
    expect(removeProject.mock.invocationCallOrder[0]).toBeLessThan(deleteFiles.mock.invocationCallOrder[0])
  })
  it('avisa de los archivos que siguen en R2 y de dónde están', async () => {
    deleteFiles.mockResolvedValueOnce(['proyectos/fisio/portada.webp', 'demos/7/video.mp4'])
    const { success, warning } = await deleteProject(7)
    expect(success).toBe(true)
    expect(warning).toContain('2 archivos siguen')
    expect(warning).toContain('proyectos/fisio y demos/7')
  })
  it('no toca los archivos si la base de datos no borra la ficha', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    removeProject.mockRejectedValueOnce(new Error('sin conexión'))
    expect((await deleteProject(7)).success).toBe(false)
    expect(deleteFiles).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
