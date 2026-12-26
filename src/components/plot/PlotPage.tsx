// La ficha de un proyecto: su sitio del Hero visto de cerca, y a su lado todo lo que hay que contar. La usan la
// página suelta y la que se abre desde el Hero (@plot).

import type { ReactNode } from 'react'
import type { InferSelectModel } from 'drizzle-orm'
import Image from 'next/image'
import ReactMarkdown from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import remarkGfm from 'remark-gfm'
import { IconArrowUpRight, IconBrandGithub } from '@tabler/icons-react'
import { MARKDOWN_COMPONENTS } from '@/lib/markdown-components'
import type { GroveTheme } from '@/lib/project-plot'
import { rehypeStops, type Scene, type StopShape } from '@/lib/project-stops'
import type { projectImages, projects } from '@/lib/schema'
import { findTechIcon } from '@/lib/tech-icons'
import { COVER_IMAGE } from './cover-image'
import PlotBack from './PlotBack'
import PlotClear from './PlotClear'
import PlotFlight from './PlotFlight'
import PlotGuide from './PlotGuide'
import PlotLife from './PlotLife'
import PlotScene, { PlotFront } from './PlotScene'
import styles from './plot.module.css'

type Project = InferSelectModel<typeof projects> & { images: InferSelectModel<typeof projectImages>[] }

function formatPeriod(start: string | null, end: string | null): string | null {
  if (!start) return null
  return end ? `${start} — ${end}` : `${start} — actualidad`
}

/** Solo lo usa el texto: la etiqueta la pone `rehypeStops` */
const FLIGHT_TAG = 'plot-flight'

export default function PlotPage({ project, theme, showRepo, shapes }: { project: Project; theme: GroveTheme; showRepo: boolean; shapes: Record<string, StopShape> }) {
  const facts = [project.status, formatPeriod(project.periodStart, project.periodEnd)].filter(Boolean).join(' · ')
  const urls = (kind: string) => project.images.filter((image) => image.kind === kind).map((image) => image.url)
  const images = { slug: project.slug, title: project.title, content: urls('content'), mockups: urls('mockup') }
  const flights: Scene[][] = []
  const components = {
    ...MARKDOWN_COMPONENTS,
    [FLIGHT_TAG]: ({ index, children }: { index: number; children: ReactNode }) => {
      const at = Number(index)
      const first = flights.slice(0, at).flatMap((scenes) => scenes.flatMap(({ pictures }) => pictures)).length
      return <PlotFlight scenes={flights[at]} theme={theme} shapes={shapes} first={first}>{children}</PlotFlight>
    },
  }

  return (
    <article data-plot-theme={theme} className={styles.page}>
      <PlotScene theme={theme} />
      <PlotLife theme={theme} />
      <PlotGuide />
      <PlotBack className={`${styles.back} inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0c1615]/80 px-3.5 text-sm font-medium text-[var(--foreground)]/80 backdrop-blur-md transition-colors hover:border-[var(--accent)]/50 hover:text-[var(--accent)]`} />

      <header data-plot-first className={styles.stage}>
        <div data-plot-cover className={`${styles.cover} ${styles[theme] ?? ''} ${project.coverUrl ? '' : styles.bare}`}>
          {project.coverUrl && <Image {...COVER_IMAGE} src={project.coverUrl} alt={`Portada de ${project.title}`} fill priority className="object-cover object-top" />}
        </div>
        <PlotFront theme={theme} />
        <h1 data-plot-sign className={styles.sign} style={{ ['--letters' as string]: Math.max(8, project.title.length) }}>
          {project.title}
        </h1>
      </header>

      <div aria-hidden="true" className={styles.end} />
      <div className={styles.text}>
        <div aria-hidden="true" className={styles.past} />
        {facts && <p className="mb-3 font-mono text-xs uppercase tracking-[0.16em] text-[#a9d6b4]">{facts}</p>}

        {project.description && <p className="mb-7 text-lg leading-relaxed text-white/90 lg:text-xl lg:leading-relaxed">{project.description}</p>}

        {project.highlights && project.highlights.length > 0 && (
          <ul className="mb-7 space-y-2">
            {project.highlights.map((highlight) => (
              <li key={highlight} className="relative pl-5 text-[15px] leading-relaxed text-white/80 before:absolute before:left-0 before:top-[0.55em] before:h-1.5 before:w-1.5 before:bg-[#8cc152] before:content-['']">
                {highlight}
              </li>
            ))}
          </ul>
        )}

        {project.techStack && project.techStack.length > 0 && (
          <div className="mb-7 flex flex-wrap gap-2">
            {project.techStack.map((tech) => {
              const Icon = findTechIcon(tech)
              return (
                <span key={tech} className="inline-flex items-center gap-1.5 rounded-md bg-[#0d2523]/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-cyan-200/90">
                  {Icon && <Icon size={11} />}
                  {tech}
                </span>
              )
            })}
          </div>
        )}

        {(project.liveUrl || showRepo) && (
          <div className="mb-14 flex flex-wrap gap-3">
            {project.liveUrl && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--background)] transition-opacity [text-shadow:none] hover:opacity-90"
              >
                Ver demo <IconArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
            {showRepo && (
              <a
                href={project.repoUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/20 bg-[#0c1615]/70 px-5 text-sm font-semibold text-white/80 transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <IconBrandGithub size={14} aria-hidden="true" /> Código
              </a>
            )}
          </div>
        )}

        {(project.content || images.mockups.length > 0) && (
          <div className="prose-dark">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, [rehypeStops, { images, collect: (scenes: Scene[]) => flights.push(scenes) - 1 }]]} components={components}>
              {project.content ?? ''}
            </ReactMarkdown>
            <PlotClear />
          </div>
        )}
      </div>
    </article>
  )
}
