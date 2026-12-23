import Hero from '@/components/sections/Hero'
import SceneLoader from '@/components/ui/SceneLoader'
import { getProfile } from '@/app/actions/profile'
import { getRecentPublishedProjects } from '@/app/actions/projects'
import { getPublicHeroPoints } from '@/lib/github/public-activity'
import { getSettings } from '@/lib/settings'

// The profile, project and settings actions invalidate this route on save.
export const revalidate = 300

export default async function Home() {
  const [profile, projects, settings] = await Promise.all([
    getProfile(),
    getRecentPublishedProjects(3),
    getSettings(),
  ])
  const activityRepoIds = settings?.activityRepoIds ?? []
  const initialActivityPoints = activityRepoIds.length
    ? await getPublicHeroPoints(activityRepoIds).catch(() => null)
    : []
  const activityTooltipEnabled = settings?.activityTooltipEnabled ?? true

  return (
    <>
      <SceneLoader hasActivity={activityRepoIds.length > 0} />
      <Hero
        profile={profile && {
          firstName: profile.firstName, lastName1: profile.lastName1, lastName2: profile.lastName2,
          location: profile.location, province: profile.province, degree: profile.degree,
          jobTitle: profile.jobTitle, bio: profile.bio, available: profile.available,
          email: profile.email, github: profile.github, linkedin: profile.linkedin,
        }}
        hasCv={Boolean(profile?.cvKey)}
        projects={projects.map(({ id, slug, title, coverUrl }) => ({ id, slug, title, coverUrl }))}
        activityTooltipEnabled={activityTooltipEnabled}
        showActivity={activityRepoIds.length > 0}
        initialActivityPoints={initialActivityPoints}
      />
    </>
  )
}
