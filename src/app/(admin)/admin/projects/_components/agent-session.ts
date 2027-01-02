import { startCapture } from '@/app/actions/mockup-agent'
import type { Guide } from '@/lib/project-editor'

export type Run = { token: string; target: string; interactive: boolean; expires: number; reviewOnly?: boolean }
export const sessionKey = (id: number) => 'capture-verified-' + id
export const approvedKey = (id: number) => 'capture-approved-' + id

/** Huellas de las propuestas ya aprobadas. Solo valen para esa misma imagen: si cambia, cambia su huella. */
export function restoreApproved(id: number): string[] {
  if (typeof window === 'undefined') return []
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(approvedKey(id)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** Sesión del agente que sigue abierta en este navegador. La comparten los mockups y el vídeo. */
export function restoreSession(id: number, repoUrl: string): Run | undefined {
  if (typeof window === 'undefined') return
  try {
    const saved = sessionStorage.getItem(sessionKey(id))
    if (!saved) return
    const run = JSON.parse(saved) as Partial<Run>
    if (typeof run.expires === 'number' && run.expires > Date.now() && run.target === repoUrl && typeof run.token === 'string') {
      return run as Run
    }
  } catch {
    return undefined
  }
}

export async function openSession(id: number, repoUrl: string, guide: Guide): Promise<Run> {
  const { shots, mockups, beats } = guide
  const token = await startCapture(id, location.origin, repoUrl, { shots, mockups, beats })
  const run = { token, target: repoUrl, interactive: true, expires: Date.now() + 7200000 }
  try {
    sessionStorage.setItem(sessionKey(id), JSON.stringify(run))
  } catch {
    // Modo privado o cuota llena: la sesión sigue activa en memoria durante esta vista.
  }
  return run
}
