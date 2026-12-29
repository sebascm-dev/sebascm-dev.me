import { preload } from 'react-dom'
import Hero from '@/components/sections/Hero'
import SceneLoader from '@/components/ui/SceneLoader'
import { POND_TEXTURE_SRC } from '@/components/ui/pond-shader'
import { getProfile } from '@/app/actions/profile'
import { getPublishedRepoIds } from '@/app/actions/projects'
import { getRecentPublishedProjects } from '@/lib/project-queries'
import { compactHeroPoints } from '@/lib/github/hero'
import { getPublicHeroPoints } from '@/lib/github/public-activity'
import { getSettings } from '@/lib/settings'
import { MAX_STOPS } from '@/lib/journey-stops'
import { socialMetadata } from '@/lib/social-metadata'
import { about } from '@/data/about'

export const metadata = socialMetadata(
  `${about.name} · Portfolio`,
  'Desarrollo aplicaciones web y automatizaciones a medida. Descubre mis proyectos y cómo resolví cada reto.',
  '/',
)

// The profile, project and settings actions invalidate this route on save.
export const revalidate = 300

export default async function Home() {
  preload(POND_TEXTURE_SRC, { as: 'image', fetchPriority: 'high' })
  const [profile, projects, activity, settings] = await Promise.all([
    getProfile(),
    getRecentPublishedProjects(MAX_STOPS),
    getPublishedRepoIds().then(async (repoIds) => ({
      hasActivity: repoIds.length > 0,
      points: repoIds.length
        ? await getPublicHeroPoints(repoIds).then(compactHeroPoints).catch(() => null)
        : compactHeroPoints([]),
    })),
    getSettings(),
  ])
  const activityTooltipEnabled = settings?.activityTooltipEnabled ?? true

  return (
    <>
      <SceneLoader hasActivity={activity.hasActivity} />
      <Hero
        profile={profile && {
          firstName: profile.firstName, lastName1: profile.lastName1, lastName2: profile.lastName2,
          location: profile.location, province: profile.province, degree: profile.degree,
          jobTitle: profile.jobTitle, bio: profile.bio, available: profile.available,
          email: profile.email, phone: profile.phone, github: profile.github, linkedin: profile.linkedin,
        }}
        hasCv={Boolean(profile?.cvKey)}
        projects={projects.map(({ id, slug, title, description, coverUrl, status }) => ({ id, slug, title, description, coverUrl, status }))}
        activityTooltipEnabled={activityTooltipEnabled}
        showActivity={activity.hasActivity}
        initialActivityPoints={activity.points}
      />
    </>
  )
}
