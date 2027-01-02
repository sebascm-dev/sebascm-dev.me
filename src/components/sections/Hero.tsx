import { about } from '@/data/about'
import ActivityGraphLoader from '@/components/ui/ActivityGraphLoader'
import HeroAmbience from '@/components/ui/HeroAmbience'
import HeroBackground from '@/components/ui/HeroBackground'
import HeroBirds from '@/components/ui/HeroBirds'
import HeroCritters from '@/components/ui/HeroCritters'
import HeroGround from '@/components/ui/HeroGround'
import HeroTerrain from '@/components/ui/HeroTerrain'
import HeroPondLoader from '@/components/ui/HeroPondLoader'
import HeroGroves from '@/components/ui/HeroGroves'
import JourneySceneLoader from '@/components/ui/JourneySceneLoader'
import HeroJourney, { RiverHint } from './HeroJourney'
import { journeyStops } from '@/lib/journey-stops'
import { buildWhatsAppUrl } from '@/lib/contact'
import { IconMapPin, IconBrandGithub, IconBrandWhatsapp, IconMail } from '@tabler/icons-react'
import type { profile as profileTable, projects as projectsTable } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'
import type { CompactHeroPoints, HeroPoint } from '@/lib/github/hero'

type Profile = Pick<InferSelectModel<typeof profileTable>,
  'firstName' | 'lastName1' | 'lastName2' | 'location' | 'province' | 'degree' |
  'jobTitle' | 'bio' | 'available' | 'email' | 'phone' | 'github' | 'linkedin'>
type Project = Pick<InferSelectModel<typeof projectsTable>, 'id' | 'slug' | 'title' | 'description' | 'coverUrl' | 'status'>

interface HeroProps {
  profile?: Profile | null
  /** Hay un currículum subido que se puede descargar */
  hasCv?: boolean
  projects?: Project[]
  showActivity: boolean
  activityTooltipEnabled?: boolean
  initialActivityPoints?: HeroPoint[] | CompactHeroPoints | null
}

export default function Hero({
  profile,
  hasCv = false,
  projects = [],
  showActivity,
  activityTooltipEnabled = true,
  initialActivityPoints,
}: HeroProps) {
  // Nombre: del perfil si está completo, fallback a about
  const firstName = profile?.firstName ?? about.name.split(' ')[0]
  const profileLastNames = [profile?.lastName1, profile?.lastName2].filter(Boolean)
  // El segundo apellido solo se enseña en escritorio: en el móvil ocuparía otra línea
  const [lastName, ...otherLastNames] = profileLastNames.length ? profileLastNames : about.name.split(' ').slice(1)

  // Rol y bio/tagline
  const role = profile?.degree ?? profile?.jobTitle ?? about.role
  const tagline = profile?.bio ?? about.tagline

  // Localización: localidad + provincia si están disponibles, fallback estático
  const location = (profile?.location && profile?.province)
    ? `${profile.location}, ${profile.province}`
    : profile?.location
    ?? profile?.province
    ?? 'Huelva, España'

  // Disponibilidad
  const available = profile?.available ?? true
  const availability = available
    ? 'Disponible para trabajar'
    : profile?.jobTitle ? `Trabajando en ${profile.jobTitle}` : 'No disponible'

  // Paradas del río en móvil y tableta, y pozas del césped en escritorio
  const stops = journeyStops(projects)

  // Enlace directo a WhatsApp con el teléfono del perfil (cae a correo si aún no hay teléfono configurado)
  const whatsappUrl = buildWhatsAppUrl(
    profile?.phone,
    `Hola ${firstName}, he visto tu portfolio y me gustaría contarte un proyecto.`
  )

  return (
    <section
      id="hero"
      className="min-h-screen flex flex-col pointer-events-none relative overflow-hidden"
    >
      {/* Fondo compartido, aquí sin cuadrícula: solo los fundidos superior/inferior */}
      <HeroBackground grid={false} fadeHeight="min(14%, 9rem)" fadeClassName="max-lg:hidden" />

      {/* Hierba en penumbra bajo toda la escena: va antes que las demás capas porque comparten z-0 */}
      <HeroGround />

      {/* Animales pequeños de la escena en un único lienzo, y pájaros que cruzan de vez en cuando */}
      <HeroCritters />
      <HeroBirds />

      {/* Últimos proyectos: pozas en el césped. Antes que el prado, que trae las briznas que van encima de las dos */}
      {stops.length > 0 && <HeroGroves projects={stops} hasRiver={showActivity} />}

      {/* Prado de los patos y su bajada: debajo del río, que le abre la orilla */}
      <HeroTerrain />

      {showActivity && (
        <ActivityGraphLoader
          tooltipEnabled={activityTooltipEnabled}
          initialPoints={initialActivityPoints}
        />
      )}

      {/* Móvil y tableta: el río baja por toda la página y se abre con el scroll */}
      <JourneySceneLoader />

      {/* Estanque pixel-art con agua animada en WebGL — pegado al borde superior derecho por donde entra el arroyo */}
      <div data-hero-pond className="hero-fade-in absolute inset-x-0 mx-auto -top-[min(9vw,50px)] z-[1] w-[min(100%,560px)] lg:hidden xl:mx-0 xl:left-auto xl:top-0 xl:right-2 xl:z-20 xl:block xl:w-[340px] min-[87.5rem]:right-8 min-[87.5rem]:w-[420px] 2xl:right-12 2xl:w-[480px] pointer-events-auto">
        <HeroPondLoader />
      </div>

      {/* Luz de noche, nubes, chaparrones, hojas y luciérnagas: por debajo del texto o sin taparlo */}
      <HeroAmbience />

      {/* Contenido: Server Component con entrada escalonada en CSS puro (se pinta con el HTML, sin esperar a JS) */}
      <div className="lg:flex-1 flex items-start">
        {/* En el móvil la presentación ocupa la primera pantalla justa, con los botones en su borde de abajo;
            si es baja (navegador con sus barras), se aprietan los huecos para que quepan */}
        <div data-journey-column className="max-sm:flex max-sm:flex-col max-sm:min-h-svh w-full max-w-[560px] lg:max-w-5xl mx-auto px-6 pt-[calc(min(100vw,560px)*0.71+0.75rem)] max-sm:[@media(max-height:740px)]:pt-[calc(100vw*0.68+0.25rem)] pb-5 max-sm:[@media(max-height:740px)]:pb-3 sm:pb-8 lg:pt-28 lg:[@media(max-height:800px)]:pt-24 lg:pb-56 pointer-events-none relative z-10">
          <div data-journey-intro data-ground-quiet className="pointer-events-auto max-lg:max-w-[80%] max-sm:flex max-sm:flex-1 max-sm:flex-col">

            {/* Nombre */}
            <p
              className="hero-enter font-mono text-xs text-[var(--accent)] mb-5 max-sm:[@media(max-height:740px)]:mb-2 sm:[@media(max-height:800px)]:mb-3 tracking-[0.25em] uppercase"
              style={{ animationDelay: '0ms' }}
            >
              Hola, soy
            </p>

            <h1
              data-journey-title
              className="hero-enter max-lg:w-fit text-[min(13.6vw,76px)] lg:text-8xl font-bold tracking-tight leading-[0.9] mb-5 max-sm:[@media(max-height:740px)]:mb-2.5 sm:[@media(max-height:800px)]:mb-3"
              style={{ animationDelay: '45ms' }}
            >
              {firstName}
              <br />
              <span className="text-[var(--foreground)]/45 lg:text-[var(--foreground)]/25">
                {lastName}
                {otherLastNames.length > 0 && <span className="hidden lg:inline"> {otherLastNames.join(' ')}</span>}
              </span>
            </h1>

            {/* Rol: en móvil, en una sola línea y sin la raya; el margen negativo aprovecha el hueco hasta el río */}
            <div
              className="hero-enter flex items-center gap-3 max-lg:-mr-5 mb-3 max-sm:[@media(max-height:740px)]:mb-2 lg:mb-5 sm:[@media(max-height:800px)]:mb-3"
              style={{ animationDelay: '90ms' }}
            >
              <div className="hidden lg:block h-[1px] w-8 bg-[var(--accent)]/40" />
              <p className="text-[13px] sm:text-base lg:text-xl text-[var(--accent)] font-medium">
                {role}
              </p>
            </div>

            <p
              data-journey-bio
              className="hero-enter text-sm sm:text-base text-[var(--foreground)]/65 lg:text-[var(--foreground)]/50 max-w-2xl leading-relaxed mb-5 max-sm:[@media(max-height:740px)]:mb-2.5 max-sm:[@media(max-height:740px)]:leading-normal sm:mb-8 sm:[@media(max-height:800px)]:mb-4"
              style={{ animationDelay: '135ms' }}
            >
              {tagline}
            </p>

            <RiverHint className="mb-5 flex sm:hidden [@media(max-height:740px)]:hidden" />

            {/* Estado laboral en móvil y tableta; en escritorio va en la esquina de abajo */}
            <p
              className={`hero-enter mb-2.5 max-sm:[@media(max-height:740px)]:mb-2 flex items-center gap-2 text-xs font-medium max-sm:mt-auto lg:hidden ${available ? 'text-emerald-400' : 'text-sky-400'}`}
              style={{ animationDelay: '160ms' }}
            >
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full bg-current ${available ? 'animate-pulse' : ''}`} />
              {availability}
            </p>

            {/* CTAs + localización (data-hero-actions: el gráfico de actividad empieza justo debajo) */}
            <div
              data-hero-actions
              className="hero-enter flex flex-col lg:flex-row max-lg:max-w-[300px] items-stretch lg:items-center gap-2.5 max-sm:[@media(max-height:740px)]:gap-2 lg:gap-4"
              style={{ animationDelay: '180ms' }}
            >
              <a
                href={profile?.github || about.github}
                target="_blank"
                rel="noopener noreferrer"
                className="relative overflow-hidden inline-flex items-center gap-2 justify-center px-4 lg:px-6 py-2.5 max-lg:min-h-11 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/15 backdrop-blur-xl text-[var(--accent)] font-semibold text-sm shadow-[0_8px_24px_rgba(34,211,238,0.15)] hover:bg-[var(--accent)]/25 transition-colors"
              >
                <div className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />
                <IconBrandGithub size={16} />
                Ver GitHub
              </a>
              <a
                href={whatsappUrl ?? `mailto:${profile?.email || about.email}`}
                target={whatsappUrl ? '_blank' : undefined}
                rel={whatsappUrl ? 'noopener noreferrer' : undefined}
                className="relative overflow-hidden inline-flex items-center gap-2 justify-center px-4 lg:px-6 py-2.5 max-lg:min-h-11 rounded-lg border border-white/15 bg-white/[0.06] backdrop-blur-xl text-[var(--foreground)]/70 font-semibold text-sm hover:bg-white/10 hover:text-[var(--foreground)] transition-colors"
              >
                <div className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                {whatsappUrl ? (
                  <IconBrandWhatsapp size={16} aria-hidden="true" />
                ) : (
                  <IconMail size={16} aria-hidden="true" />
                )}
                Cuéntame tu Proyecto
              </a>
              <span className="hidden lg:flex items-center gap-1.5 text-[var(--foreground)]/30 text-xs ml-2">
                <IconMapPin size={12} />
                {location}
              </span>
            </div>

          </div>
        </div>
      </div>

      <HeroJourney
        stops={stops}
        email={profile?.email || about.email}
        github={profile?.github || about.github}
        location={location}
        linkedin={profile?.linkedin || about.linkedin}
        hasCv={hasCv}
        name={[firstName, lastName, ...otherLastNames].join(' ')}
        company={profile?.jobTitle ?? undefined}
      />

      {/* Badge estado laboral — abajo a la izquierda, en línea con "Actividad en tiempo real" del otro extremo.
          En móvil y tableta va encima de los botones */}
      <div
        data-hero-status
        className="hero-fade-in absolute bottom-4 left-6 z-20 hidden lg:flex items-center gap-4"
        style={{ animationDelay: '160ms' }}
      >
        {available ? (
          <>
            <span className="relative overflow-hidden inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-400/25 bg-emerald-400/10 backdrop-blur-xl text-emerald-400 text-[11px] font-medium tracking-wide">
              <div className="pointer-events-none absolute inset-x-1.5 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {availability}
            </span>
            {profile?.jobTitle && (
              <span className="text-[11px] text-[var(--foreground)]/35 font-medium tracking-wide">
                {profile.jobTitle}
              </span>
            )}
          </>
        ) : (
          <span className="relative overflow-hidden inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-sky-400/25 bg-sky-400/10 backdrop-blur-xl text-sky-400 text-[11px] font-medium tracking-wide">
            <div className="pointer-events-none absolute inset-x-1.5 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            {availability}
          </span>
        )}
      </div>
    </section>
  )
}
