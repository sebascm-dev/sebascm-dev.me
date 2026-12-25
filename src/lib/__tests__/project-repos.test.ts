import { describe, expect, it } from 'vitest'
import { mergeProjectRepos } from '../project-repos'

const repo = (id: string) => ({ id, name: id, url: `https://github.com/yo/${id}`, isPrivate: false })
const project = (id: number, repoId: string | null, published: boolean, repoUrl: string | null = null) => ({ id, repoId, published, repoUrl })

describe('mergeProjectRepos', () => {
  it('pone primero lo visible, luego las fichas ocultas y al final lo que nunca se ha mostrado', () => {
    const entries = mergeProjectRepos([repo('a'), repo('b'), repo('c')], [project(1, 'b', false), project(2, 'c', true)])
    expect(entries.map(({ key, project }) => [key, project?.id])).toEqual([['c', 2], ['b', 1], ['a', undefined]])
  })

  it('enlaza por URL una ficha creada a mano, sin duplicarla', () => {
    const entries = mergeProjectRepos([repo('a')], [project(1, null, true, 'https://github.com/Yo/A.git/')])
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ repo: { id: 'a' }, project: { id: 1 } })
  })

  it('conserva las fichas sin repositorio en la cuenta', () => {
    const entries = mergeProjectRepos([], [project(1, null, true), project(2, 'borrado', true)])
    expect(entries.map(({ key }) => key)).toEqual(['project-1', 'project-2'])
  })
})
