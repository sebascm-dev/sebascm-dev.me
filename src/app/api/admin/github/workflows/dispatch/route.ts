import { getAdminUser } from '@/lib/auth'
import { dispatchWorkflow } from '@/lib/github.server'
import { NextResponse } from 'next/server'
import type { WorkflowDispatchPayload } from '@/lib/github.types'

const SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/
const SAFE_REF = /^[A-Za-z0-9_./-]+$/

export async function POST(req: Request) {
  const admin = await getAdminUser()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }
  const body = (raw && typeof raw === 'object' ? raw : {}) as Partial<WorkflowDispatchPayload>
  const missing = (['repo', 'workflowId', 'ref'] as const).filter((k) => !body[k])
  if (missing.length > 0) {
    return NextResponse.json(
      { error: 'Missing required fields', fields: missing },
      { status: 400 }
    )
  }

  if (
    typeof body.repo !== 'string' ||
    !SAFE_SEGMENT.test(body.repo) ||
    !SAFE_SEGMENT.test(String(body.workflowId)) ||
    typeof body.ref !== 'string' ||
    !SAFE_REF.test(body.ref) ||
    body.ref.includes('..')
  ) {
    return NextResponse.json({ error: 'Invalid workflow dispatch parameters' }, { status: 400 })
  }

  try {
    const result = await dispatchWorkflow(body as WorkflowDispatchPayload)
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('[POST /api/admin/github/workflows/dispatch]', error)
    return NextResponse.json({ error: 'No se pudo lanzar el flujo de trabajo en GitHub.' }, { status: 502 })
  }
}
