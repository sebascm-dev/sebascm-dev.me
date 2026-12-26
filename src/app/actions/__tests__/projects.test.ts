import { beforeEach, describe, expect, it, vi } from 'vitest'

const { saved, stored } = vi.hoisted(() => ({ saved: [] as Record<string, unknown>[], stored: [] as Record<string, unknown>[] }))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn(), unstable_cache: (load: unknown) => load }))
vi.mock('@/lib/auth', () => ({ getAdminUser: async () => ({ id: 'admin' }) }))
vi.mock('@/lib/r2', () => ({ uploadFile: async (_: Buffer, key: string) => ({ url: `https://r2/${key}`, key }), deleteFile: vi.fn() }))
vi.mock('@/lib/db', () => ({
  db: {
    $count: async () => 0,
    update: () => ({ set: (values: Record<string, unknown>) => ({ where: async () => void saved.push(values) }) }),
    insert: () => ({ values: async (values: Record<string, unknown>) => void stored.push(values) }),
  },
}))
vi.mock('@/lib/github/detect-stack', () => ({}))
vi.mock('@/lib/github/queries', () => ({}))
vi.mock('@/lib/ai/generate-project-brief', () => ({}))

import { saveProject } from '../projects'

const form = (extra: Record<string, string | File>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries({ id: '7', title: 'App Fisio', slug: 'fisio', techStack: '', ...extra })) data.append(key, value)
  return data
}

beforeEach(() => {
  saved.length = 0
  stored.length = 0
})

describe('subir una captura a su hueco', () => {
  const content = '### Reservas\n<!-- CAPTURA: elegir hora -->\n### Agenda\n<!-- CAPTURA: la semana -->'

  it('la guarda y la pone en el texto, sin tocar los demás huecos', async () => {
    const result = await saveProject({ success: false }, form({ content, 'capture-1': new File(['x'], 'la semana.webp', { type: 'image/webp' }) }))
    expect(result.success).toBe(true)
    expect(result.content).toMatch(/!\[la semana\]\(https:\/\/r2\/proyectos\/fisio\/content-\d+-la%20semana\.webp\)$/)
    expect(result.content).toContain('<!-- CAPTURA: elegir hora -->')
    expect(saved.at(-1)).toEqual({ content: result.content })
    expect(stored).toMatchObject([{ projectId: 7, kind: 'content' }])
  })

  it('sin capturas nuevas no cambia el texto', async () => {
    const result = await saveProject({ success: false }, form({ content, 'capture-0': new File([], '') }))
    expect(result).toEqual({ success: true, id: 7 })
    expect(stored).toEqual([])
  })
})
