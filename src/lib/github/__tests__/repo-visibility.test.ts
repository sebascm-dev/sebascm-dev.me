// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { isPrivateRepo } from '../repo-visibility'

const repos = vi.hoisted(() => vi.fn())
vi.mock('../queries', () => ({ getActivityRepositories: repos }))

beforeEach(() => {
  repos.mockResolvedValue([
    { id: 'pub', url: 'https://github.com/yo/pub', isPrivate: false },
    { id: 'priv', url: 'https://github.com/yo/priv', isPrivate: true },
  ])
})

it.each([
  ['público', { repoId: 'pub', repoUrl: null }, false],
  ['privado', { repoId: 'priv', repoUrl: null }, true],
  ['privado enlazado a mano', { repoId: null, repoUrl: 'https://github.com/yo/priv' }, true],
  ['enlazado que ya no existe', { repoId: 'fuera', repoUrl: null }, true],
  ['sin verificar, puesto a mano', { repoId: null, repoUrl: 'https://github.com/otra/web' }, true],
  ['ID público con URL privada', { repoId: 'pub', repoUrl: 'https://github.com/yo/priv' }, true],
])('%s', async (_name, project, expected) => {
  await expect(isPrivateRepo(project)).resolves.toBe(expected)
})

it('no enseña el código si GitHub no responde', async () => {
  repos.mockRejectedValue(new Error('502'))
  await expect(isPrivateRepo({ repoId: 'pub', repoUrl: null })).resolves.toBe(true)
})
