'use client'

import { useEffect, useRef, useState } from 'react'
import { IconCopy, IconRefresh } from '@tabler/icons-react'
import {
  acceptCandidate,
  candidates,
  endCapture,
  inspectCandidate,
  preparedBatch,
  rejectCandidate,
  type Candidate,
} from '@/app/actions/mockup-agent'
import { capturePrompt } from '@/lib/agent-prompts'
import type { Guide, Edition } from '@/lib/project-editor'
import { toast } from '@/lib/toast'
import { Button, buttonLook, inputClass } from '@/components/admin/ui'
import { problem as describe } from '@/components/admin/old-version'
import { useConfirm } from '@/components/admin/ui/Confirm'
import { Group } from './Group'
import { approvedKey, openSession, restoreApproved, restoreSession, sessionKey, type Run } from './agent-session'
import s from './editor.module.css'

// Lo aprobado se guarda en el navegador, así que recargar no lo pierde.
const problem = (error: unknown, text: string) => describe(error, text, ' Las aprobadas se conservan.')

export function AgentGallery({
  id,
  guide,
  repoUrl,
  append,
  cover,
}: {
  id: number
  repoUrl: string
  guide: Guide
  append: (items: Edition['album']) => void
  cover: (file: File) => void
}) {
  const key = sessionKey(id)
  const remote = process.env.NODE_ENV === 'production'
  const restore = () => restoreSession(id, repoUrl)
  const [run, setRun] = useState<Run | undefined>(() => (remote ? undefined : restore()))
  const [checking, setChecking] = useState(remote)
  const [batch, setBatch] = useState<(Run & { count: number }) | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    let stored: string | null = null
    if (remote) {
      try {
        stored = sessionStorage.getItem(key)
      } catch {
        stored = null
      }
    }
    void preparedBatch(id)
      .then((value) => {
        if (!active) return
        setBatch(value)
        if (remote) {
          let previous: Run | null = null
          try {
            previous = stored ? (JSON.parse(stored) as Run) : null
          } catch {
            previous = null
          }
          const valid = Boolean(previous && previous.target === repoUrl && previous.expires > Date.now())
          setRun(value ? (valid && previous ? previous : value) : undefined)
        }
      })
      .catch((error) => {
        // Sin bandeja se puede seguir, pero una pestaña antigua la daría por vacía.
        if (active) setError(problem(error, ''))
      })
      .finally(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [id, remote, repoUrl, key])
  const [items, setItems] = useState<Candidate[]>([])
  const [selected, select] = useState(() => restoreApproved(id))
  const approved = items.filter((item) => selected.includes(item.hash))
  useEffect(() => {
    try {
      if (selected.length) localStorage.setItem(approvedKey(id), JSON.stringify(selected))
      else localStorage.removeItem(approvedKey(id))
    } catch {
      // Modo privado o cuota llena: mantenemos la selección en memoria.
    }
  }, [id, selected])
  const [busy, setBusy] = useState(false)
  const [opened, open] = useState<{ item: Candidate; url: string }>()
  const [ready, setReady] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!run || busy) return
    let alive = true
    const refresh = async () => {
      if (document.hidden) return
      try {
        if (remote && !run.reviewOnly && run.expires <= Date.now()) {
          const pending = await preparedBatch(id)
          if (alive) setRun(pending ?? undefined)
          return
        }
        const list = await candidates(id, run.token)
        if (alive) {
          setItems(list)
          select((previous) => previous.filter((hash) => list.some((item) => item.hash === hash)))
        }
      } catch (error) {
        if (alive && remote) {
          const pending = await preparedBatch(id).catch(() => undefined)
          if (!alive) return
          if (pending !== undefined && pending?.token !== run.token) {
            sessionStorage.removeItem(key)
            setItems([])
            setRun(pending ?? undefined)
            return
          }
        }
        if (alive) setError(problem(error, 'No se pudo leer la sesión. Si ha caducado, inicia otra.'))
      }
    }
    void refresh()
    const timer = setInterval(refresh, 10000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [id, run, busy, remote, key])
  async function act(fn: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (error) {
      setError(problem(error, 'No se pudo completar la operación. Comprueba la sesión y actualiza la bandeja.'))
    } finally {
      setBusy(false)
    }
  }
  const [manual, setManual] = useState(false)
  const ask = useConfirm()
  async function copyPrompt(session: Run) {
    try {
      await navigator.clipboard.writeText(capturePrompt(session.token))
      setManual(false)
      toast.success('Prompt copiado. Pégalo en Codex o Claude Code.')
    } catch {
      setManual(true)
    }
  }
  async function begin() {
    const saved = await openSession(id, repoUrl, guide)
    setRun(saved)
    await copyPrompt(saved)
  }
  function forget() {
    if (run?.reviewOnly || remote) setBatch(null)
    if (!run?.reviewOnly || remote) sessionStorage.removeItem(key)
    setRun(restore())
    setItems([])
    select([])
    setError('')

    open(undefined)
  }
  async function importBatch() {
    if (!run) return
    const uploaded: Edition['album'] = []
    try {
      for (const row of approved) {
        uploaded.push(await acceptCandidate(id, run.token, row.hash))
        select((prev) => prev.filter((h) => h !== row.hash))
        setItems((prev) => prev.filter((i) => i.hash !== row.hash))
      }
      toast.success('Selección añadida. Guarda la ficha para aplicar el orden.')
    } finally {
      if (uploaded.length) append(uploaded)
    }
  }
  return (
    <Group title="Capturas con agente">
      {!run ? (
        <>
          <p>
            Genera el prompt para Codex o Claude Code. El agente seguirá el plan y dejará los mockups aquí para tu
            revisión.
          </p>
          {repoUrl ? (
            <>
              <strong className="font-medium">{repoUrl.replace(/^https:\/\/(www\.)?github\.com\//, '')}</strong>
              <p>
                El agente clona el proyecto y lo arranca en tu ordenador con datos inventados, sin internet ni conexión con
                producción. Necesitas acceso de lectura desde Git local.
                {remote &&
                  ' El agente tiene dos horas para enviar propuestas. Podrás revisarlas aquí durante siete días desde cualquier dispositivo.'}
              </p>
            </>
          ) : (
            <p>Selecciona un repositorio en GitHub y guarda la ficha para preparar la demo.</p>
          )}
          <Button
            className="justify-self-start"
            disabled={checking || busy || !repoUrl || !guide.shots.length}
            onClick={() => act(begin)}
            icon={<IconCopy size={15} aria-hidden="true" />}
          >
            Crear y copiar prompt
          </Button>
          {batch && (
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2.5 justify-self-start"
              disabled={busy}
              onClick={() => {
                setItems([])
                setError('')
                setRun(batch)
              }}
            >
              {remote ? 'Abrir bandeja privada' : 'Ejemplo anterior sin verificar'} · {batch.count} propuestas
            </Button>
          )}
          <p>
            {guide.shots.length
              ? `El plan pide ${guide.shots.length} capturas y ${guide.mockups.length} composiciones.`
              : 'Genera primero el plan en la pestaña GitHub.'}
          </p>
        </>
      ) : (
        <>
          {run.reviewOnly ? (
            <>
              <p>
                {remote
                  ? 'Bandeja privada del proyecto.'
                  : 'Demo con datos ficticios. El correo y el recordatorio son recreaciones.'}{' '}
                Disponible hasta el {new Date(run.expires).toLocaleDateString('es-ES')}.
              </p>
              {!remote && (
                <Button
                  size="sm"
                  className="justify-self-start"
                  disabled={busy}
                  onClick={() => {
                    setItems([])
                    setRun(restore())
                    setError('')
                  }}
                >
                  Volver a capturas
                </Button>
              )}
            </>
          ) : (
            <>
              <p>
                {run.target} · Demo aislada · Acceso del agente hasta las{' '}
                {new Date(run.expires).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
              </p>
              <Button
                className="justify-self-start"
                disabled={busy}
                onClick={() => act(() => copyPrompt(run))}
                icon={<IconCopy size={15} aria-hidden="true" />}
              >
                Volver a copiar prompt
              </Button>
              <details key={run.token} open={manual}>
                <summary>{manual ? 'Copia el prompt manualmente' : 'Ver prompt'}</summary>
                <textarea
                  className={inputClass}
                  aria-label="Prompt para el agente"
                  readOnly
                  rows={8}
                  value={capturePrompt(run.token)}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </details>
              <p>
                Abre Claude Code o Codex en la carpeta del portfolio y pega el prompt. Acepta portfolio-mockups si
                te lo pide.{' '}
                {remote
                  ? 'Puedes cerrar esta pestaña y revisar el lote desde el móvil.'
                  : 'Mantén el servidor local en marcha.'}
              </p>
            </>
          )}
          <div className="flex items-center justify-between gap-3">
            <strong className="font-medium">Por revisar · {items.length - approved.length}</strong>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => act(async () => setItems(await candidates(id, run.token)))}
              icon={<IconRefresh size={14} aria-hidden="true" />}
            >
              Actualizar
            </Button>
          </div>
          {items.map((item) => (
            <div className={s.row} key={item.hash}>
              <p className="flex-1">
                {item.order}. {item.caption} · {item.kind === 'content' ? 'Captura' : 'Mockup'}
                {item.accessory && (
                  <small style={{ display: 'block' }}>
                    {item.accessory === 'correo' ? 'Correo de ejemplo' : 'Recordatorio de calendario de ejemplo'}
                  </small>
                )}
                {item.origins?.map((o, i) => (
                  <small key={i} style={{ display: 'block' }}>
                    {o.path} · {o.commit.slice(0, 8)}
                  </small>
                ))}
              </p>
              <button
                type="button"
                {...buttonLook({ size: 'sm' }, 'data-[accepted=true]:text-ok')}
                data-accepted={selected.includes(item.hash)}
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    const url = await inspectCandidate(id, run.token, item.hash)
                    setReady(false)
                    open({ item, url })
                    dialog.current?.showModal()
                  })
                }
              >
                {selected.includes(item.hash) ? 'Aceptada' : 'Revisar'}
              </button>
            </div>
          ))}
          {!!approved.length && (
            <Button variant="primary" className="justify-self-start" pending={busy} onClick={() => act(importBatch)}>
              Subir a la biblioteca y añadir a la ficha · {approved.length}
            </Button>
          )}
          <p>
            {remote ? 'Las propuestas están en la bandeja privada.' : 'Las propuestas quedan en este equipo.'} Al
            subirlas tendrán URL pública. Guarda la ficha para mostrar la selección.
          </p>
          <Button
            size="sm"
            className="justify-self-start"
            disabled={busy}
            onClick={() =>
              ask({
                title: run.reviewOnly ? '¿Eliminar el lote pendiente?' : '¿Cerrar la sesión de capturas?',
                description: 'El agente se queda sin acceso y se eliminan las propuestas que no hayas subido.',
                action: run.reviewOnly ? 'Eliminar lote' : 'Cerrar sesión',
                danger: true,
                onConfirm: () =>
                  void act(async () => {
                    if (remote || run.expires > Date.now()) await endCapture(id, run.token)
                    forget()
                  }),
              })
            }
          >
            {run.reviewOnly ? 'Eliminar lote pendiente' : 'Cerrar sesión de capturas'}
          </Button>
          <dialog className={s.dialog} ref={dialog} onClose={() => open(undefined)}>
            {opened && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt={opened.item.caption} src={opened.url} onLoad={() => setReady(true)} />
                <div className={s.dialogActions}>
                  <Button onClick={() => dialog.current?.close()}>Cerrar</Button>
                  <Button
                    onClick={() => {
                      dialog.current?.close()
                      void act(async () => {
                        await rejectCandidate(id, run.token, opened.item.hash)
                        select((prev) => prev.filter((h) => h !== opened.item.hash))
                      })
                    }}
                  >
                    Descartar
                  </Button>
                  <Button
                    disabled={!ready}
                    onClick={() => {
                      dialog.current?.close()
                      void act(async () => {
                        const response = await fetch(opened.url)
                        if (!response.ok) throw Error('Propuesta no disponible')
                        const blob = await response.blob()
                        cover(new File([blob], 'portada.webp', { type: 'image/webp' }))
                      })
                    }}
                  >
                    Usar de portada
                  </Button>
                  <Button
                    variant="primary"
                    disabled={!ready}
                    onClick={() => {
                      const h = opened.item.hash
                      select((prev) => (prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]))
                      dialog.current?.close()
                    }}
                  >
                    {selected.includes(opened.item.hash) ? 'Quitar selección' : 'Sin datos privados · Aprobar'}
                  </Button>
                </div>
              </>
            )}
          </dialog>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Group>
  )
}
