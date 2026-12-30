// GitHub de mentira para la gráfica de actividad: tres repositorios inventados con un año de trabajo.
const DAY = 86400000
export const REPOS = [
  { id: 'R_demo_servicios', name: 'web-servicios-demo', age: 178, bursts: [[4, 9, 5], [60, 20, 4], [120, 26, 6], [165, 10, 4]] },
  { id: 'R_demo_talleres', name: 'reservas-taller-demo', age: 300, bursts: [[210, 24, 5], [262, 20, 6], [292, 8, 4]] },
  { id: 'R_demo_ceramica', name: 'tienda-ceramica-demo', age: 44, bursts: [[1, 5, 4], [26, 16, 5]] },
]
const MESSAGES = ['Mejora la portada', 'Añade el formulario de solicitud', 'Ajusta la vista móvil', 'Corrige el calendario', 'Ordena los servicios']

// Siempre la misma serie: las capturas salen iguales cada vez que se repiten.
function noise(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

function history(repo) {
  const random = noise(repo.name.length * 7919)
  const today = Date.now()
  const nodes = []
  for (let ago = repo.age; ago >= 0; ago--) {
    const strength = repo.bursts.reduce((n, [centre, width, peak]) => n + peak * Math.exp(-(((ago - centre) / (width / 2)) ** 2)), 0.25)
    const count = Math.floor(strength * (0.45 + random()))
    for (let i = 0; i < count; i++) {
      const at = new Date(today - ago * DAY)
      at.setUTCHours(8 + Math.floor(random() * 9), Math.floor(random() * 60), 0, 0)
      if (at.getTime() > today) continue
      const oid = (repo.name + ago + '-' + i).replace(/\W/g, '')
      nodes.push({ oid, committedDate: at.toISOString(), messageHeadline: MESSAGES[(ago + i) % MESSAGES.length], url: 'https://example.com/' + oid, additions: 20, deletions: 6 })
    }
  }
  return nodes.reverse()
}

const reply = (data) => Response.json({ data }, { headers: { date: new Date().toUTCString() } })

export default async function respond(request) {
  if (new URL(request.url).hostname !== 'api.github.com') return
  const { query, variables } = await request.json()
  if (/viewer/.test(query)) return reply({ viewer: { id: 'demo', login: 'ejemplo' } })
  if (/RepoHistory/.test(query)) {
    const nodes = history(REPOS.find((r) => r.name === variables.name)).filter((n) => n.committedDate >= variables.since)
    return reply({ repository: { defaultBranchRef: { target: { history: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } } } } })
  }
  if (/ActivityRepos/.test(query))
    return reply({
      user: {
        repositories: {
          nodes: REPOS.map((r) => ({
            id: r.id, name: r.name, homepageUrl: null, url: 'https://github.com/ejemplo/' + r.name, isPrivate: false,
            createdAt: new Date(Date.now() - r.age * DAY).toISOString(), pushedAt: new Date().toISOString(),
            defaultBranchRef: { name: 'main' }, releases: { nodes: [] },
          })),
        },
      },
    })
}
