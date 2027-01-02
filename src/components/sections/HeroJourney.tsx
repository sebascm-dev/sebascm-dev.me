import Image from 'next/image'
import PlotLink from '@/components/plot/PlotLink'
import { groveKinds, type GroveKind, type GroveTheme } from '@/components/ui/grove-theme'
import {
  IconArrowUp, IconArrowUpRight, IconBrandGithub, IconBrandLinkedin, IconFileDownload, IconMail, IconMapPin,
} from '@tabler/icons-react'
import type { JourneyStop } from '@/lib/journey-stops'

export function TurtleNook() {
  return (
    <div aria-hidden="true" className="pointer-events-none relative min-h-[52px] w-full max-w-[300px] flex-1 sm:mb-5 sm:h-24 lg:hidden">
      <div className="absolute inset-0 grid content-center justify-items-center [container-type:size]">
        <div className="journey-nook relative h-[96px] w-[216px]">
          <span className="journey-turtle absolute left-[68px] top-[46px]" />
        </div>
      </div>
    </div>
  )
}

/** Legibles sobre la hierba en sombra que pinta ProjectGroves debajo */
const LEGIBLE = '[text-shadow:0_1px_2px_rgba(0,0,0,0.85)]'
const SURFACES: Record<GroveTheme, string> = {
  slab: 'hero-grove-stone',
  blanket: 'hero-grove-cloth',
  raft: 'rounded-[36px] hero-grove-sunk',
}

function Stop({ stop, kind }: { stop: JourneyStop; kind: GroveKind }) {
  const isPlot = kind.theme !== 'raft'
  const content = (
    <>
      {stop.image && (
        <span data-journey-pool className={`relative ${isPlot ? 'mb-9' : 'mb-6'} block aspect-[8/5]`}>
          <span className={`absolute inset-0 overflow-hidden ${SURFACES[kind.theme]}`}>
            <Image
              src={stop.image}
              alt=""
              fill
              sizes="(max-width: 640px) 63vw, 330px"
              className={`${isPlot ? 'hero-grove-web' : 'rounded-[36px]'} object-contain bg-[#111918]`}
            />
          </span>
        </span>
      )}
      <span
        data-journey-text
        className={`relative block px-1 max-sm:group-odd:-mr-[20%] max-sm:group-even:-ml-[20%] ${LEGIBLE}`}
      >
        <span className={`block font-mono text-[15px] font-bold leading-tight text-[#f6f9ee] [overflow-wrap:anywhere] ${stop.building ? 'pr-9' : ''}`}>
          {stop.title}
        </span>
        {stop.summary && <span className="mt-1 block text-[13px] leading-snug text-[#d5e4d0]">{stop.summary}</span>}
        <span className="mt-1.5 flex items-center gap-1 text-[13px] font-bold text-[#8df0ec]">
          Ver el proyecto
          <IconArrowUpRight size={14} stroke={2.6} aria-hidden="true" />
        </span>
        {/* Aún en obras: va a su ritmo */}
        {stop.building && <span aria-hidden="true" className="journey-turtle absolute -right-1.5 top-0" />}
      </span>
    </>
  )
  const link =
    'hero-grove block rounded-3xl text-inherit no-underline transition-[filter] duration-150 active:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[var(--accent)]'
  return (
    <PlotLink href={stop.href} data-grove-theme={kind.theme} className={link}>
      {content}
    </PlotLink>
  )
}

interface FooterProps {
  name: string
  linkedin: string
  hasCv: boolean
  company?: string
}

/** Pie de página: va escrito sobre el mar en el que desemboca el río (lo pinta JourneyScene) */
function JourneyFooter({ name, linkedin, hasCv, company }: FooterProps) {
  const link = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-white'
  return (
    <footer
      data-journey-footer
      role="contentinfo"
      className={`pointer-events-auto pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[104px] text-center ${LEGIBLE}`}
    >
      <nav aria-label="Pie de página" className="flex flex-wrap justify-center gap-x-5">
        <a href={linkedin} target="_blank" rel="noopener noreferrer" className={link}>
          <IconBrandLinkedin size={18} aria-hidden="true" />
          LinkedIn
        </a>
        {hasCv && (
          <a href="/api/cv" className={link}>
            <IconFileDownload size={18} aria-hidden="true" />
            Currículum
          </a>
        )}
        <a href="#hero" aria-label="Volver al estanque" className={link}>
          <IconArrowUp size={18} aria-hidden="true" />
          Al estanque
        </a>
      </nav>
      <p className="mt-1 text-xs text-white/80">
        © {new Date().getFullYear()} {name}
        {company && ` · ${company}`}
      </p>
    </footer>
  )
}

/**
 * Lo que se encuentra al bajar por el río en móvil y tableta: proyectos en las orillas, el nido y el
 * contacto. Es contenido normal del servidor; JourneyScene mide estas cajas y dibuja el río a su alrededor.
 */
export default function HeroJourney({ stops, email, github, location, ...footer }: FooterProps & {
  stops: JourneyStop[]
  email: string
  github: string
  location: string
}) {
  const kinds = groveKinds(stops)
  return (
    <div className="pointer-events-none relative z-10 mx-auto w-full max-w-[560px] px-5 pt-20 lg:hidden">
      {stops.length > 0 && (
        <section aria-labelledby="journey-projects">
          <h2 id="journey-projects" className="sr-only">Proyectos</h2>
          <ol>
            {stops.map((stop, i) => {
              const side = i % 2 === 0 ? 'left' : 'right'
              const kind = kinds[i]
              return (
                <li
                  key={stop.key}
                  data-journey-stop={side}
                  data-grove-theme={kind.theme}
                  data-grove-keepsake={kind.keepsake}
                  className={`group pointer-events-auto mb-40 w-[63%] max-w-[330px] ${side === 'right' ? 'ml-auto' : ''}`}
                >
                  <Stop stop={stop} kind={kind} />
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {/* Hueco para el árbol de la cigüeña y el prado con el nido */}
      <div aria-hidden="true" className="h-16" />
      <div aria-hidden="true" data-journey-nest className="h-[min(64vw,250px)]" />

      <section aria-labelledby="journey-contact" className="pb-9 pr-[62px] pt-5">
        <div data-ground-quiet className="pointer-events-auto mx-auto flex w-fit max-w-full flex-col items-center">
          <div className="mb-3 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/scene/mailbox.webp" alt="" width={43} height={50} loading="lazy" decoding="async" className="shrink-0" style={{ imageRendering: 'pixelated' }} />
            <div>
              <h2 id="journey-contact" className="text-2xl font-bold leading-tight tracking-tight">¿Hablamos?</h2>
              <p className="flex items-center gap-1 text-xs text-[var(--foreground)]/60">
                <IconMapPin size={12} aria-hidden="true" className="shrink-0" />
                {location}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={`mailto:${email}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent)]/40 bg-[#0c2a30] px-4 text-sm font-semibold text-[var(--accent)]"
            >
              <IconMail size={16} aria-hidden="true" />
              Escríbeme
            </a>
            <a
              href={github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#161616] px-4 text-sm font-semibold text-[var(--foreground)]/80"
            >
              <IconBrandGithub size={16} aria-hidden="true" />
              GitHub
            </a>
          </div>
        </div>
      </section>

      <JourneyFooter {...footer} />
    </div>
  )
}
