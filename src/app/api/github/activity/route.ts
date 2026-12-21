import { NextResponse } from 'next/server';
import { buildDailyPoints, heroHistoryWindow, heroWindow } from '@/lib/github/hero';
import { fetchHeroCommits } from '@/lib/github/queries';
import { getSettings } from '@/lib/settings';

// Only GitHub requests are cached. Apply the saved selection on every public request.
export const revalidate = 0;

export async function GET() {
  try {
    const ids = (await getSettings())?.activityRepoIds;
    if (!ids?.length) return NextResponse.json({ points: [] });

    const window = heroWindow();
    const { commits, repoCreations } = await fetchHeroCommits(heroHistoryWindow(window), ids);
    const points = repoCreations.length ? buildDailyPoints(commits, repoCreations, window) : [];
    return NextResponse.json({ points }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('GitHub hero activity error:', error);
    return NextResponse.json({ points: [] }, { status: 500 });
  }
}
