import { NextResponse } from 'next/server';
import { getPublicHeroPoints } from '@/lib/github/public-activity';
import { getPublishedRepoIds } from '@/app/actions/projects';

export const revalidate = 0;

export async function GET() {
  try {
    const ids = await getPublishedRepoIds();
    if (!ids.length) return NextResponse.json({ points: [] });

    const points = await getPublicHeroPoints(ids);
    return NextResponse.json({ points }, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  } catch (error) {
    console.error('GitHub hero activity error:', error);
    return NextResponse.json({ points: [] }, { status: 500 });
  }
}
