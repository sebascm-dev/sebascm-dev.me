// Paradas del río en el móvil: los proyectos publicados en el panel, del más nuevo al más antiguo.

export interface JourneyStop {
  key: string
  title: string
  summary?: string
  image?: string
  href: string
  /** Aún en obras: lleva una tortuga al lado */
  building: boolean
}

export interface StopProject {
  slug: string
  title: string
  description: string | null
  coverUrl: string | null
  status: string | null
}

/** Con más paradas el recorrido se hace largo para llegar al contacto */
export const MAX_STOPS = 5

export function journeyStops(projects: StopProject[]): JourneyStop[] {
  return projects.slice(0, MAX_STOPS).map(({ slug, title, description, coverUrl, status }) => ({
    key: slug,
    title,
    summary: description ?? undefined,
    image: coverUrl ?? undefined,
    href: `/proyectos/${slug}`,
    building: status === 'En desarrollo',
  }))
}
