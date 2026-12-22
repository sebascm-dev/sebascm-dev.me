import Image from 'next/image'
import Link from 'next/link'
import { IconArrowUpRight, IconBrandGithub, IconChevronDown, IconMail, IconMapPin } from '@tabler/icons-react'
import type { JourneyStop } from '@/lib/journey-stops'

const BOARD = 'journey-board block w-full text-[#3b2414] no-underline'

function Board({ stop }: { stop: JourneyStop }) {
  const content = (
    <>
      {stop.image && (
        <span className="relative mb-2.5 block aspect-[8/5] overflow-hidden border-2 border-[#4a2f1a]">
          <Image src={stop.image} alt="" fill sizes="(max-width: 640px) 60vw, 320px" className="object-cover object-top" />
        </span>
      )}
      <span className="block font-mono text-[15px] font-bold leading-tight [overflow-wrap:anywhere]">{stop.title}</span>
      {stop.summary && <span className="mt-1 block text-[13px] leading-snug text-[#5b3b1d]">{stop.summary}</span>}
      {stop.href && (
        <span className="mt-2 flex items-center gap-1 text-[13px] font-bold text-[#0b4f5c]">
          {stop.external ? 'Ver la web' : 'Ver el proyecto'}
          <IconArrowUpRight size={14} stroke={2.6} aria-hidden="true" />
        </span>
      )}
    </>
  )
  const focus = 'transition-transform duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)]'
  if (!stop.href) return <div className={BOARD}>{content}</div>
  if (stop.external) {
    return (
      <a href={stop.href} target="_blank" rel="noopener noreferrer" className={`${BOARD} ${focus}`}>
        {content}
      </a>
    )
  }
  return (
    <Link href={stop.href} className={`${BOARD} ${focus}`}>
      {content}
    </Link>
  )
}

/**
 * Lo que se encuentra al bajar por el río en móvil y tableta: proyectos en las orillas, el nido y el
 * contacto. Es contenido normal del servidor; JourneyScene mide estas cajas y dibuja el río a su alrededor.
 */
export default function HeroJourney({ stops, email, github, location }: {
  stops: JourneyStop[]
  email: string
  github: string
  location: string
}) {
  return (
    <div className="pointer-events-none relative z-10 mx-auto w-full max-w-[560px] px-5 lg:hidden">
      <p className="flex items-center gap-1.5 pb-12 pl-1 font-mono text-xs text-[var(--foreground)]/60">
        Sigue el río
        <IconChevronDown size={14} aria-hidden="true" className="journey-hint text-[var(--accent)]" />
      </p>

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
                  <Board stop={stop} />
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {/* Hueco para el árbol de la cigüeña y el prado con el nido */}
      <div aria-hidden="true" className="h-16" />
      <div aria-hidden="true" data-journey-nest className="h-[min(64vw,250px)]" />

      <section aria-labelledby="journey-contact" className="pb-28 pl-1 pt-10">
        <div className="pointer-events-auto max-w-[74%]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/scene/mailbox.webp" alt="" width={52} height={60} className="mb-3" style={{ imageRendering: 'pixelated' }} />
          <h2 id="journey-contact" className="mb-2 text-3xl font-bold tracking-tight">¿Hablamos?</h2>
          <p className="mb-5 text-sm leading-relaxed text-[var(--foreground)]/70">
            Cuéntame qué necesitas y te respondo por correo.
          </p>
          <div className="flex flex-col items-start gap-3">
            <a
              href={`mailto:${email}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent)]/40 bg-[#0c2a30] px-5 text-sm font-semibold text-[var(--accent)]"
            >
              <IconMail size={16} aria-hidden="true" />
              Escríbeme
            </a>
            <a
              href={github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 bg-[#161616] px-5 text-sm font-semibold text-[var(--foreground)]/80"
            >
              <IconBrandGithub size={16} aria-hidden="true" />
              GitHub
            </a>
            <span className="mt-1 flex items-center gap-1.5 text-xs text-[var(--foreground)]/60">
              <IconMapPin size={12} aria-hidden="true" />
              {location}
            </span>
          </div>
        </div>
      </section>
    </div>
  )
}
