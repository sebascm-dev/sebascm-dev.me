import Hero from '@/components/sections/Hero'
import SceneLoader from '@/components/ui/SceneLoader'
import { getProfile } from '@/app/actions/profile'
import { getPublishedRepoIds } from '@/app/actions/projects'
import { getRecentPublishedProjects } from '@/lib/project-queries'
import { getPublicHeroPoints } from '@/lib/github/public-activity'
import { getSettings } from '@/lib/settings'
import { MAX_STOPS } from '@/lib/journey-stops'

// The profile, project and settings actions invalidate this route on save.
export const revalidate = 300

export default async function Home() {
  const [profile, projects, repoIds, settings] = await Promise.all([
    getProfile(),
    getRecentPublishedProjects(MAX_STOPS),
    getPublishedRepoIds(),
    getSettings(),
  ])
  const initialActivityPoints = repoIds.length
    ? await getPublicHeroPoints(repoIds).catch(() => null)
    : []
  const activityTooltipEnabled = settings?.activityTooltipEnabled ?? true

  return (
    <>
      <SceneLoader hasActivity={repoIds.length > 0} />
      <Hero
        profile={profile && {
          firstName: profile.firstName, lastName1: profile.lastName1, lastName2: profile.lastName2,
          location: profile.location, province: profile.province, degree: profile.degree,
          jobTitle: profile.jobTitle, bio: profile.bio, available: profile.available,
          email: profile.email, github: profile.github, linkedin: profile.linkedin,
        }}
        hasCv={Boolean(profile?.cvKey)}
        projects={projects.map(({ id, slug, title, description, coverUrl, status }) => ({ id, slug, title, description, coverUrl, status }))}
        activityTooltipEnabled={activityTooltipEnabled}
        showActivity={repoIds.length > 0}
        initialActivityPoints={initialActivityPoints}
      />
    </>
  )
}
