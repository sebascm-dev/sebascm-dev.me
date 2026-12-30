import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { db } from './db'
import type { Candidate } from '@/app/actions/mockup-agent'
import type { Guide } from './project-editor'

type Plan = Pick<Guide, 'shots' | 'mockups' | 'beats'> & {
  projectId: number
  title: string
  repository: string
  existing: number
}
const pool = db.$client
const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export const isAgentToken = (token: string) => /^mcp1_[a-f0-9]{64}$/.test(token)
function key(token: string) {
  if (isAgentToken(token)) return digest(token)
  if (/^review_[a-f0-9]{64}$/.test(token)) return token.slice(7)
  throw Error('Sesión no válida')
}

// Only an authenticated administrator can initialize storage. The API never runs DDL.
async function ensureInbox() {
  await pool.query(`
    CREATE SCHEMA IF NOT EXISTS portfolio_private;
    REVOKE ALL ON SCHEMA portfolio_private FROM PUBLIC;
    CREATE TABLE IF NOT EXISTS portfolio_private.sessions (
      id text PRIMARY KEY, project integer UNIQUE NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
      repo text NOT NULL, plan jsonb NOT NULL,
      deadline timestamptz NOT NULL DEFAULT now() + interval '2 hours',
      expiry timestamptz NOT NULL DEFAULT now() + interval '7 days'
    );
    CREATE TABLE IF NOT EXISTS portfolio_private.proposals (
      batch text REFERENCES portfolio_private.sessions(id) ON DELETE CASCADE,
      position integer CHECK (position BETWEEN 1 AND 32),
      hash text NOT NULL, meta jsonb NOT NULL, image bytea NOT NULL CHECK(octet_length(image) <= 4000000),
      PRIMARY KEY(batch, position), UNIQUE(batch, hash)
    );
    REVOKE ALL ON portfolio_private.sessions, portfolio_private.proposals FROM PUBLIC;
  `)
}

export async function purgeInbox() {
  if (!(await pool.query("SELECT to_regclass('portfolio_private.sessions') AS name")).rows[0].name) return
  await pool.query('DELETE FROM portfolio_private.sessions WHERE expiry <= now()')
}

export async function beginJob(plan: Plan, repo: string) {
  await ensureInbox()
  await purgeInbox()
  const token = 'mcp1_' + randomBytes(32).toString('hex')
  const result = await pool.query(
    `INSERT INTO portfolio_private.sessions(id, project, repo, plan)
    SELECT $1,id,repo_url,$2 FROM public.projects WHERE id=$3 AND repo_url=$4
    ON CONFLICT(project) DO NOTHING`,
    [key(token), JSON.stringify(plan), plan.projectId, repo],
  )
  if (!result.rowCount) throw Error('Revisa la sesión anterior o guarda el repositorio.')
  return token
}

export async function savedBatch(id: number) {
  const exists = await pool.query("SELECT to_regclass('portfolio_private.sessions') AS name")
  if (!exists.rows[0].name) return null
  const { rows } = await pool.query(
    `SELECT s.id, s.expiry, count(p.hash)::int AS count
    FROM portfolio_private.sessions s LEFT JOIN portfolio_private.proposals p ON p.batch=s.id
    WHERE s.project=$1 AND s.expiry>now() GROUP BY s.id`,
    [id],
  )
  const row = rows[0]
  return row
    ? {
        token: 'review_' + row.id,
        count: row.count as number,
        expires: row.expiry.getTime() as number,
        target: 'Bandeja privada',
        interactive: false,
        reviewOnly: true,
      }
    : null
}

export async function readJob(token: string, agent = false) {
  if (agent && !isAgentToken(token)) throw Error('Token no válido')
  const { rows } = await pool.query(
    `SELECT s.plan,s.deadline,s.project FROM portfolio_private.sessions s
    JOIN public.projects p ON p.id=s.project WHERE s.id=$1 AND s.expiry>now()
    AND (NOT $2::boolean OR (s.deadline>now() AND p.repo_url=s.repo))`,
    [key(token), agent],
  )
  if (!rows.length) throw Error('Sesión no disponible')
  return {
    ...(rows[0].plan as Plan),
    projectId: Number(rows[0].project),
    expires: rows[0].deadline.getTime(),
    requireOrigin: true,
    interactive: true,
  }
}

export async function gallery(token: string): Promise<Candidate[]> {
  const { rows } = await pool.query(
    `SELECT meta FROM portfolio_private.proposals WHERE batch=$1 ORDER BY position`,
    [key(token)],
  )
  return rows.map((row) => row.meta)
}

export async function stage(token: string, bytes: Buffer, meta: Omit<Candidate, 'hash'>) {
  const hash = digest(bytes)
  const { rowCount } = await pool.query(
    `INSERT INTO portfolio_private.proposals(batch, position, hash, meta, image)
    SELECT s.id,$2,$3,$4,$5 FROM portfolio_private.sessions s JOIN public.projects p ON p.id=s.project
    WHERE s.id=$1 AND s.deadline>now() AND s.expiry>now() AND p.repo_url=s.repo
    ON CONFLICT DO NOTHING`,
    [key(token), meta.order, hash, JSON.stringify({ ...meta, hash }), bytes],
  )
  if (!rowCount && !(await gallery(token)).some((item) => item.hash === hash && item.order === meta.order))
    throw Error('Orden ocupado o propuesta repetida')
  return hash
}

export async function asset(token: string, hash: string): Promise<{ item: Candidate; bytes: Buffer }> {
  const { rows } = await pool.query(
    'SELECT meta,image FROM portfolio_private.proposals WHERE batch=$1 AND hash=$2',
    [key(token), hash],
  )
  if (!rows.length || digest(rows[0].image) !== hash) throw Error('Propuesta no disponible')
  return { item: rows[0].meta, bytes: rows[0].image }
}
export async function discard(token: string, hash: string) {
  await pool.query('DELETE FROM portfolio_private.proposals WHERE batch=$1 AND hash=$2', [key(token), hash])
}
export async function closeJob(token: string) {
  await pool.query('DELETE FROM portfolio_private.sessions WHERE id=$1', [key(token)])
}
