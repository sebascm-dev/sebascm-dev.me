import { NextResponse } from 'next/server'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * Daily keepalive ping invoked by Vercel Cron so Supabase's free tier
 * does not pause the project after 7 days of inactivity.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    await db.execute(sql`select 1`)
    return NextResponse.json(
      { ok: true, timestamp: new Date().toISOString() },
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
