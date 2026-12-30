import { beforeEach, describe, expect, it, vi } from 'vitest'

const { steps, saved, state } = vi.hoisted(() => ({
  /** En qué orden se toca el almacén y la base de datos. */
  steps: [] as string[],
  saved: [] as Record<string, unknown>[],
  state: { uploadFails: false, saveFails: false },
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn(), unstable_cache: (load: unknown) => load }))
vi.mock('@/lib/auth', () => ({ getAdminUser: async () => ({ id: 'admin' }) }))
vi.mock('@/lib/r2', () => ({
  uploadFile: async (_: Buffer, key: string) => {
    if (state.uploadFails) throw new Error('sin red')
    steps.push('sube')
    return { url: `https://r2/${key}`, key }
  },
  deleteFile: async (key: string) => void steps.push(`borra ${key}`),
}))
vi.mock('@/lib/db', () => ({
  db: {
    select: () => ({ from: () => ({ limit: async () => [{ id: 1, avatarKey: 'foto-vieja', cvKey: 'cv-viejo' }] }) }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          if (state.saveFails) throw new Error('sin base de datos')
          steps.push('guarda')
          saved.push(values)
        },
      }),
    }),
  },
}))

import { updateCv, updateProfile } from '../profile'

const form = (values: Record<string, string | File>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.append(key, value)
  return data
}
const pdf = () => new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' })
const photo = () => new File(['foto'], 'yo.webp', { type: 'image/webp' })

beforeEach(() => {
  steps.length = 0
  saved.length = 0
  Object.assign(state, { uploadFails: false, saveFails: false })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('updateCv', () => {
  it('cambia solo el CV: no toca ningún otro dato del perfil', async () => {
    expect(await updateCv(form({ cv: pdf() }))).toEqual({ success: true })
    expect(Object.keys(saved[0]).sort()).toEqual(['cvKey', 'cvUrl', 'updatedAt'])
  })

  it('borra el CV anterior cuando el nuevo ya está guardado', async () => {
    await updateCv(form({ cv: pdf() }))
    expect(steps).toEqual(['sube', 'guarda', 'borra cv-viejo'])
  })

  it.each(['uploadFails', 'saveFails'] as const)('conserva el CV anterior si algo falla (%s)', async (failure) => {
    state[failure] = true
    expect((await updateCv(form({ cv: pdf() }))).success).toBe(false)
    expect(steps).not.toContain('borra cv-viejo')
  })

  it('rechaza lo que no es un PDF o pesa demasiado', async () => {
    const heavy = new File([new Uint8Array(4_000_001)], 'cv.pdf', { type: 'application/pdf' })
    expect((await updateCv(form({ cv: photo() }))).error).toMatch(/PDF/)
    expect((await updateCv(form({ cv: heavy }))).error).toMatch(/4 MB/)
    expect(steps).toEqual([])
  })
})

describe('updateProfile', () => {
  it('guarda los datos sin tocar el CV ni la foto que ya había', async () => {
    await updateProfile(form({ firstName: ' Alex ', dni: '', experience: '3', available: 'true', avatar: new File([], '') }))
    expect(saved[0]).toMatchObject({ firstName: 'Alex', dni: null, experience: 3, available: true })
    for (const column of ['cvUrl', 'cvKey', 'avatarUrl', 'avatarKey']) expect(saved[0]).not.toHaveProperty(column)
    expect(steps).toEqual(['guarda'])
  })

  it('cambia la foto sin quedarse sin ninguna a medio camino', async () => {
    await updateProfile(form({ firstName: 'Alex', avatar: photo() }))
    expect(saved[0].avatarKey).toMatch(/yo\.webp$/)
    expect(steps).toEqual(['sube', 'guarda', 'borra foto-vieja'])
  })
})
