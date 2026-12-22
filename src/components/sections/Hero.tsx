import { about } from '@/data/about'
import ActivityGraphLoader from '@/components/ui/ActivityGraphLoader'
import HeroAmbience from '@/components/ui/HeroAmbience'
import HeroBackground from '@/components/ui/HeroBackground'
import HeroBirds from '@/components/ui/HeroBirds'
import HeroCritters from '@/components/ui/HeroCritters'
import HeroTerrain from '@/components/ui/HeroTerrain'
import HeroPondLoader from '@/components/ui/HeroPondLoader'
import HeroProjectStack from '@/components/ui/HeroProjectStack'
import { IconMapPin, IconBrandGithub, IconMail } from '@tabler/icons-react'
import type { profile as profileTable, projects as projectsTable } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'
import type { HeroPoint } from '@/lib/github/hero'

type Profile = Pick<InferSelectModel<typeof profileTable>,
  'firstName' | 'lastName1' | 'lastName2' | 'location' | 'province' | 'degree' |
  'jobTitle' | 'bio' | 'available' | 'email' | 'github'>
type Project = Pick<InferSelectModel<typeof projectsTable>, 'id' | 'slug' | 'title' | 'coverUrl'>

interface HeroProps {
  profile?: Profile | null
  projects?: Project[]
  showActivity: boolean
  activityTooltipEnabled?: boolean
  initialActivityPoints?: HeroPoint[] | null
}

export default function Hero({
  profile,
  projects = [],
  showActivity,
  activityTooltipEnabled = true,
  initialActivityPoints,
}: HeroProps) {
  // Nombre: del perfil si está completo, fallback a about
  const firstName = profile?.firstName ?? about.name.split(' ')[0]
  const lastName = [profile?.lastName1, profile?.lastName2].filter(Boolean).join(' ') || about.name.split(' ').slice(1).join(' ')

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

  return (
    <section
      id="hero"
      className="min-h-screen flex flex-col pointer-events-none relative overflow-hidden"
    >
      {/* Fondo compartido, aquí sin cuadrícula: solo los fundidos superior/inferior */}
      <HeroBackground grid={false} fadeHeight="14%" />

      {/* Animales pequeños de la escena en un único lienzo, y pájaros que cruzan de vez en cuando */}
      <HeroCritters />
      <HeroBirds />

      {/* Prado de los patos y su bajada: debajo del río, que le abre la orilla */}
      <HeroTerrain />

      {showActivity && (
        <ActivityGraphLoader
          tooltipEnabled={activityTooltipEnabled}
          initialPoints={initialActivityPoints}
        />
      )}

      {/* Estanque pixel-art con agua animada en WebGL — pegado al borde superior derecho por donde entra el arroyo */}
      <div data-hero-pond className="hero-fade-in hidden xl:block absolute top-0 right-2 w-[340px] min-[1400px]:right-8 min-[1400px]:w-[420px] 2xl:right-12 2xl:w-[480px] z-20 pointer-events-auto">
        <HeroPondLoader />
      </div>

      {/* Stack de últimos proyectos — desplazado bajo el estanque si hay proyectos publicados */}
      {projects.length > 0 && (
        <div className="hidden xl:block absolute top-[340px] right-[8%] z-20 pointer-events-auto">
          <HeroProjectStack projects={projects} />
        </div>
      )}

      {/* Luz de noche, nubes, chaparrones, hojas y luciérnagas: por debajo del texto o sin taparlo */}
      <HeroAmbience />

      {/* Contenido: Server Component con entrada escalonada en CSS puro (se pinta con el HTML, sin esperar a JS) */}
      <div className="flex-1 flex items-start">
        <div className="w-full max-w-5xl mx-auto px-6 pt-24 sm:pt-28 sm:[@media(max-height:800px)]:pt-24 pb-72 sm:pb-56 pointer-events-none relative z-10">
          <div className="pointer-events-auto">

            {/* Nombre */}
            <p
              className="hero-enter font-mono text-xs text-[var(--accent)] mb-5 sm:[@media(max-height:800px)]:mb-3 tracking-[0.25em] uppercase"
              style={{ animationDelay: '0ms' }}
            >
              Hola, soy
            </p>

            <h1
              className="hero-enter text-6xl sm:text-8xl font-bold tracking-tight leading-[0.9] mb-5 sm:[@media(max-height:800px)]:mb-3"
              style={{ animationDelay: '45ms' }}
            >
              {firstName}
              <br />
              <span className="text-[var(--foreground)]/25">{lastName}</span>
            </h1>

            {/* Rol con línea decorativa */}
            <div
              className="hero-enter flex items-center gap-3 mb-5 sm:[@media(max-height:800px)]:mb-3"
              style={{ animationDelay: '90ms' }}
            >
              <div className="h-[1px] w-8 bg-[var(--accent)]/40" />
              <p className="text-lg sm:text-xl text-[var(--accent)] font-medium">
                {role}
              </p>
            </div>

            <p
              className="hero-enter text-sm sm:text-base text-[var(--foreground)]/50 max-w-2xl leading-relaxed mb-8 sm:[@media(max-height:800px)]:mb-4"
              style={{ animationDelay: '135ms' }}
            >
              {tagline}
            </p>

            {/* CTAs + localización (data-hero-actions: el gráfico de actividad empieza justo debajo) */}
            <div
              data-hero-actions
              className="hero-enter flex flex-col sm:flex-row items-start sm:items-center gap-4"
              style={{ animationDelay: '180ms' }}
            >
              <a
                href={profile?.github || about.github}
                target="_blank"
                rel="noopener noreferrer"
                className="relative overflow-hidden inline-flex items-center gap-2 justify-center px-6 py-2.5 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/15 backdrop-blur-xl text-[var(--accent)] font-semibold text-sm shadow-[0_8px_24px_rgba(34,211,238,0.15)] hover:bg-[var(--accent)]/25 transition-colors"
              >
                <div className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />
                <IconBrandGithub size={16} />
                Ver GitHub
              </a>
              <a
                href={`mailto:${profile?.email || about.email}`}
                className="relative overflow-hidden inline-flex items-center gap-2 justify-center px-6 py-2.5 rounded-lg border border-white/15 bg-white/[0.06] backdrop-blur-xl text-[var(--foreground)]/70 font-semibold text-sm hover:bg-white/10 hover:text-[var(--foreground)] transition-colors"
              >
                <div className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
                <IconMail size={16} />
                Cuéntame tu Proyecto
              </a>
              <span className="hidden sm:flex items-center gap-1.5 text-[var(--foreground)]/30 text-xs ml-2">
                <IconMapPin size={12} />
                {location}
              </span>
            </div>

          </div>
        </div>
      </div>

      {/* Badge estado laboral — abajo a la izquierda, en línea con "Actividad en tiempo real" del otro extremo */}
      <div
        className="hero-fade-in absolute bottom-4 left-6 z-20 flex items-center gap-4"
        style={{ animationDelay: '160ms' }}
      >
        {available ? (
          <>
            <span className="relative overflow-hidden inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-400/25 bg-emerald-400/10 backdrop-blur-xl text-emerald-400 text-[11px] font-medium tracking-wide">
              <div className="pointer-events-none absolute inset-x-1.5 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Disponible para trabajar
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
            {profile?.jobTitle ? `Trabajando en ${profile.jobTitle}` : 'No disponible'}
          </span>
        )}
      </div>
    </section>
  )
}
