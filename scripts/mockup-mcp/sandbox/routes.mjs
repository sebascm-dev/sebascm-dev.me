// Qué archivo del commit pinta cada dirección. Next.js App Router, con rutas dinámicas.
const page = /^(?:src\/)?app\/((?:.+\/)?)page\.[jt]sx?$/

export function pageRoutes(files) {
  const routes = []
  for (const entry of files) {
    const folders = page.exec(entry)?.[1].split('/').filter(Boolean)
    // Los huecos (@x) y las rutas interceptadas ((.)x) repiten una página que ya tiene su archivo propio.
    if (!folders || folders.some((f) => f.startsWith('@') || /^\(\.+\)/.test(f))) continue
    const segments = folders.filter((f) => !f.startsWith('('))
    routes.push({ entry, path: '/' + segments.join('/'), segments })
  }
  return routes
}

const weight = (segments) => segments.reduce((n, s) => n * 3 + (s.startsWith('[') ? (s.includes('...') ? 0 : 1) : 2), 0)

export function entryFor(routes, pathname) {
  const parts = decodeURIComponent(pathname).split('/').filter(Boolean)
  const fits = ({ segments }) => {
    const rest = segments.findIndex((s) => s.includes('...'))
    if (rest >= 0) {
      if (parts.length < rest + (segments[rest].startsWith('[[') ? 0 : 1)) return false
    } else if (segments.length !== parts.length) return false
    return segments.slice(0, rest < 0 ? undefined : rest).every((s, i) => s.startsWith('[') || s === parts[i])
  }
  return routes.filter(fits).sort((a, b) => weight(b.segments) - weight(a.segments))[0]?.entry
}

// Ni la grabadora ni las capturas entran en zonas internas.
export function allowed(url, origin) {
  const u = new URL(url)
  if (u.origin !== origin || u.username || u.password) return false
  return !/(^|[/._-])(admin\w*|staff|intranet|backoffice|dashboard|internal|management|gestion|panel)([/._-]|$)/i.test(
    decodeURIComponent(u.pathname),
  )
}
