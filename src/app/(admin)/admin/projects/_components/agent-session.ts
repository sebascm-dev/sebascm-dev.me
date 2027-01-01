import { startCapture } from '@/app/actions/mockup-agent'
import type { Guide } from '@/lib/project-editor'

export type Run = { token: string; target: string; interactive: boolean; expires: number; reviewOnly?: boolean }
export const sessionKey = (id: number) => 'capture-verified-' + id
export const approvedKey = (id: number) => 'capture-approved-' + id

/** Huellas de las propuestas ya aprobadas. Solo valen para esa misma imagen: si cambia, cambia su huella. */
export function restoreApproved(id: number): string[] {
  if (typeof window === 'undefined') return []
  return JSON.parse(localStorage.getItem(approvedKey(id)) ?? '[]')
}

/** Sesión del agente que sigue abierta en este navegador. La comparten los mockups y el vídeo. */
export function restoreSession(id: number, repoUrl: string): Run | undefined {
  if (typeof window === 'undefined') return
  const saved = sessionStorage.getItem(sessionKey(id))
  if (!saved) return
  const run: Run = JSON.parse(saved)
  if (run.expires > Date.now() && run.target === repoUrl) return run
}

export async function openSession(id: number, repoUrl: string, guide: Guide): Promise<Run> {
  const { shots, mockups, beats } = guide
  const token = await startCapture(id, location.origin, repoUrl, { shots, mockups, beats })
  const run = { token, target: repoUrl, interactive: true, expires: Date.now() + 7200000 }
  sessionStorage.setItem(sessionKey(id), JSON.stringify(run))
  return run
}
