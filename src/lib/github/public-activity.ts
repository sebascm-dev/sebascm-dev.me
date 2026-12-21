import { unstable_cache } from 'next/cache'
import { GITHUB_CACHE_TAG, GITHUB_OWNER } from './client'
import { buildDailyPoints, heroHistoryWindow, heroWindow, type HeroPoint } from './hero'
import { fetchHeroCommits } from './queries'

// Compartido entre / (ISR) y GET /api/github/activity para reutilizar la misma entrada de caché
// y evitar volver a llamar a la función serverless cada vez que se navega a la portada.
const getCachedPoints = unstable_cache(
  async (ids: string[], window: ReturnType<typeof heroWindow>): Promise<HeroPoint[]> => {
    const { commits, repoCreations } = await fetchHeroCommits(heroHistoryWindow(window), ids)
    return repoCreations.length ? buildDailyPoints(commits, repoCreations, window) : []
  },
  ['public-activity', GITHUB_OWNER],
  { revalidate: 300, tags: [GITHUB_CACHE_TAG] }
)

export async function getPublicHeroPoints(ids: string[]): Promise<HeroPoint[]> {
  if (!ids.length) return []
  return getCachedPoints(ids, heroWindow())
}
