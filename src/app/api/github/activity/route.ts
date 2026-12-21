import { unstable_cache } from 'next/cache';
import { GITHUB_CACHE_TAG, GITHUB_OWNER } from '@/lib/github/client';
import { NextResponse } from 'next/server';
import { buildDailyPoints, heroHistoryWindow, heroWindow } from '@/lib/github/hero';
import { fetchHeroCommits } from '@/lib/github/queries';
import { getSettings } from '@/lib/settings';

// Check visibility on every request. Never reuse a graph across selections or Madrid days.
const getPoints = unstable_cache(async (ids: string[], window: ReturnType<typeof heroWindow>) => {
  const { commits, repoCreations } = await fetchHeroCommits(heroHistoryWindow(window), ids);
  return repoCreations.length ? buildDailyPoints(commits, repoCreations, window) : [];
}, ['public-activity', GITHUB_OWNER], { revalidate: 300, tags: [GITHUB_CACHE_TAG] });

export const revalidate = 0;

export async function GET() {
  try {
    const ids = (await getSettings())?.activityRepoIds;
    if (!ids?.length) return NextResponse.json({ points: [] });

    const points = await getPoints(ids, heroWindow());
    return NextResponse.json({ points }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GitHub hero activity error:', error);
    return NextResponse.json({ points: [] }, { status: 500 });
  }
}
