// Paradas del río en el móvil: los proyectos publicados y, detrás, las webs que ya salen en la gráfica
// por su repositorio y todavía no tienen ficha. Sin datos de commits: solo nombre y enlace.

import { sitePreviews } from '@/data/site-previews'
import type { HeroPoint } from '@/lib/github/hero'

export interface JourneyStop {
  key: string
  title: string
  summary?: string
  image?: string
  /** Ruta interna (ficha) o web externa; sin enlace si aún no está en línea */
  href?: string
  external: boolean
}

interface StopProject {
  slug: string
  title: string
  coverUrl: string | null
}

/** Con más paradas el recorrido se hace largo para llegar al contacto */
const MAX_STOPS = 5

const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.[a-z]{2,4}$/, '').replace(/[^a-z0-9]/g, '')

const hostOf = (url: string) => {
  try {
    return new URL(url).host
  } catch {
    return null
  }
}

export function journeyStops(projects: StopProject[], points: HeroPoint[], ownUrl: string): JourneyStop[] {
  const stops: JourneyStop[] = projects.map(({ slug, title, coverUrl }) => ({
    key: slug,
    title,
    image: coverUrl ?? undefined,
    href: `/proyectos/${slug}`,
    external: false,
  }))
  const known = new Set(projects.flatMap(({ slug, title }) => [plain(slug), plain(title)]))
  const own = hostOf(ownUrl)

  // Del más nuevo al más antiguo, como baja el agua
  for (const point of [...points].reverse()) {
    for (const name of point.newRepos) {
      const url = point.repoSites?.[name]
      const preview = sitePreviews[name]
      // Este mismo portfolio no es una parada: ya estás en él
      if (!url || preview?.own || hostOf(url) === own || known.has(plain(name)) || (preview && known.has(plain(preview.title)))) continue
      known.add(plain(name))
      stops.push({
        key: name,
        title: preview?.title ?? name,
        summary: preview?.summary,
        image: preview?.image,
        href: preview?.offline ? undefined : url,
        external: true,
      })
    }
  }
  return stops.slice(0, MAX_STOPS)
}
