import Image from 'next/image'
import Link from 'next/link'
import {
  IconArrowUp, IconArrowUpRight, IconBrandGithub, IconBrandLinkedin, IconChevronDown, IconFileDownload, IconMail, IconMapPin,
} from '@tabler/icons-react'
import type { JourneyStop } from '@/lib/journey-stops'

/** En el móvil va en la primera pantalla, encima de los botones; en tableta, debajo de ellos */
export function RiverHint({ className }: { className: string }) {
  return (
    <p className={`items-center gap-1.5 font-mono text-xs text-[var(--foreground)]/60 ${className}`}>
      Sigue el río
      <IconChevronDown size={14} aria-hidden="true" className="journey-hint text-[var(--accent)]" />
    </p>
  )
}

/** Legibles sobre la hierba en sombra que pinta ProjectGroves debajo */
const LEGIBLE = '[text-shadow:0_1px_2px_rgba(0,0,0,0.85)]'

function Stop({ stop }: { stop: JourneyStop }) {
  const content = (
    <>
      {stop.image && (
        <span data-journey-pool className="relative mb-6 block aspect-[8/5]">
          <Image src={stop.image} alt="" fill sizes="(max-width: 640px) 63vw, 330px" className="rounded-[36px] object-cover object-top" />
        </span>
      )}
      <span data-journey-text className={`relative block px-1 ${LEGIBLE}`}>
        <span className={`block font-mono text-[15px] font-bold leading-tight text-[#f6f9ee] [overflow-wrap:anywhere] ${stop.href ? '' : 'pr-9'}`}>
          {stop.title}
        </span>
        {stop.summary && <span className="mt-1 block text-[13px] leading-snug text-[#d5e4d0]">{stop.summary}</span>}
        {stop.href ? (
          <span className="mt-1.5 flex items-center gap-1 text-[13px] font-bold text-[#8df0ec]">
            {stop.external ? 'Ver la web' : 'Ver el proyecto'}
            <IconArrowUpRight size={14} stroke={2.6} aria-hidden="true" />
          </span>
        ) : (
          // Aún en obras: va a su ritmo
          <span aria-hidden="true" className="journey-turtle absolute -right-1.5 top-0" />
        )}
      </span>
    </>
  )
  const link =
    'block rounded-3xl text-inherit no-underline transition-[filter] duration-150 active:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[var(--accent)]'
  if (!stop.href) return <div>{content}</div>
  if (stop.external) {
    return (
      <a href={stop.href} target="_blank" rel="noopener noreferrer" className={link}>
        {content}
      </a>
    )
  }
  return (
    <Link href={stop.href} className={link}>
      {content}
    </Link>
  )
}

interface FooterProps {
  name: string
  linkedin: string
  hasCv: boolean
  available: boolean
  company?: string
}

/** Pie de página: va escrito sobre el mar en el que desemboca el río (lo pinta JourneyScene) */
function JourneyFooter({ name, linkedin, hasCv, available, company }: FooterProps) {
  const link = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-white'
  return (
    <footer
      data-journey-footer
      role="contentinfo"
      className={`pointer-events-auto pb-[calc(1rem+env(safe-area-inset-bottom))] pl-1 pt-[104px] ${LEGIBLE}`}
    >
      <nav aria-label="Pie de página" className="flex flex-wrap gap-x-4">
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
      <p className="mt-1.5 flex items-center gap-2 text-xs text-white/90">
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${available ? 'animate-pulse bg-emerald-300' : 'bg-sky-300'}`} />
        {available ? 'Disponible para trabajar' : company ? `Trabajando en ${company}` : 'No disponible'}
      </p>
      <p className="mt-1 text-xs text-white/80">
        © {new Date().getFullYear()} {name}
        {available && company && ` · ${company}`}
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
  return (
    <div className="pointer-events-none relative z-10 mx-auto w-full max-w-[560px] px-5 max-sm:pt-9 lg:hidden">
      <RiverHint className="hidden pb-12 pl-1 sm:flex" />

      {stops.length > 0 && (
        <section aria-labelledby="journey-projects">
          <h2 id="journey-projects" className="sr-only">Proyectos</h2>
          <ol>
            {stops.map((stop, i) => {
              const side = i % 2 === 0 ? 'left' : 'right'
              return (
                <li
                  key={stop.key}
                  data-journey-stop={side}
                  className={`journey-stop pointer-events-auto mb-40 w-[63%] max-w-[330px] ${side === 'right' ? 'ml-auto' : ''}`}
                >
                  <Stop stop={stop} />
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {/* Hueco para el árbol de la cigüeña y el prado con el nido */}
      <div aria-hidden="true" className="h-16" />
      <div aria-hidden="true" data-journey-nest className="h-[min(64vw,250px)]" />

      <section aria-labelledby="journey-contact" className="pb-9 pl-1 pt-5">
        <div className="pointer-events-auto max-w-[calc(100%-62px)]">
          <div className="mb-3 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/scene/mailbox.webp" alt="" width={43} height={50} className="shrink-0" style={{ imageRendering: 'pixelated' }} />
            <div>
              <h2 id="journey-contact" className="text-2xl font-bold leading-tight tracking-tight">¿Hablamos?</h2>
              <p className="flex items-center gap-1 text-xs text-[var(--foreground)]/60">
                <IconMapPin size={12} aria-hidden="true" className="shrink-0" />
                {location}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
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
