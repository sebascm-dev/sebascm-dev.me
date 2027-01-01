'use client'

import { useState } from 'react'
import { IconCopy } from '@tabler/icons-react'
import { filmPrompt } from '@/lib/agent-prompts'
import type { Guide } from '@/lib/project-editor'
import { toast } from '@/lib/toast'
import { problem } from '@/components/admin/old-version'
import { Button, inputClass } from '@/components/admin/ui'
import { openSession, restoreSession } from './agent-session'
import { Group } from './Group'

/** El encargo del promo: el agente clona el proyecto, elige qué enseñar, lo rueda y lo monta. */
export function FilmPrompt({ id, repoUrl, guide }: { id?: number; repoUrl: string; guide: Guide }) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = Boolean(id && repoUrl && guide.shots.length)

  async function create() {
    if (!id) return
    setBusy(true)
    setError('')
    try {
      const run = restoreSession(id, repoUrl) ?? (await openSession(id, repoUrl, guide))
      const text = filmPrompt(run.token)
      setPrompt(text)
      await navigator.clipboard.writeText(text).then(
        () => toast.success('Prompt copiado. Pégalo en Codex o Claude Code.'),
        () => toast.error('Selecciona el texto y cópialo manualmente.'),
      )
    } catch (error) {
      setError(problem(error, 'No se pudo abrir la sesión. Si hay un lote anterior en Galería, ciérralo y vuelve a intentarlo.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Group title="Vídeo con agente">
      <p>
        El agente clona el proyecto, lo arranca en tu ordenador con datos inventados, elige qué enseñar y monta un promo
        con música, rótulos y la app real en un móvil 3D. La voz se genera en tu gráfica. Lo deja en{' '}
        <code>out/video</code>, con voz y sin voz, para que lo revises y lo subas aquí.
      </p>
      {!ready && <p>Guarda la ficha con su repositorio y genera el plan desde GitHub para crear el prompt.</p>}
      <Button
        className="justify-self-start"
        disabled={!ready}
        pending={busy}
        onClick={create}
        icon={<IconCopy size={16} aria-hidden="true" />}
      >
        {busy ? 'Preparando…' : 'Crear y copiar prompt de vídeo'}
      </Button>
      {error && <p role="alert">{error}</p>}
      {prompt && (
        <textarea className={inputClass} aria-label="Prompt de vídeo para el agente" rows={14} readOnly value={prompt} onFocus={(e) => e.target.select()} />
      )}
      {guide.beats.length > 0 && (
        <details>
          <summary>Guion de partida · {guide.beats.length} escenas</summary>
          {guide.beats.map((beat, i) => (
            <p key={i}>
              {i + 1}. {beat.split('|')[0].trim()}
            </p>
          ))}
        </details>
      )}
    </Group>
  )
}
