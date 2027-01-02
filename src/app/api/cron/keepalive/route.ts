import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { purgeInbox } from '@/lib/remote-inbox'
import { purgeVideoParts } from '@/lib/r2'
import { GITHUB_CACHE_TAG } from '@/lib/github/client'
import { refreshGithubSnapshots } from '@/lib/github/snapshot'

export const dynamic = 'force-dynamic'

/**
 * Daily keepalive ping invoked by Vercel Cron so Supabase's free tier
 * does not pause the project after 7 days of inactivity, and keeps
 * the persistent GitHub dashboard snapshots warm every morning.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'CRON_SECRET not configured' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    await db.execute(sql`select 1`)
    await Promise.allSettled([
      purgeInbox().catch(() => console.error('Error al limpiar la bandeja caducada')),
      purgeVideoParts().catch((error) => console.error('Error al limpiar los trozos de vídeo', error)),
    ])
    let githubSynced = false
    try {
      await refreshGithubSnapshots()
      revalidateTag(GITHUB_CACHE_TAG, 'max')
      githubSynced = true
    } catch (error) {
      console.error('[cron/keepalive] github snapshot refresh failed (non-fatal)', error)
    }
    return NextResponse.json(
      { ok: true, githubSynced, timestamp: new Date().toISOString() },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('[cron/keepalive] database ping failed', error)
    return NextResponse.json(
      { ok: false },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
