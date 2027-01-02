'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { unstable_isUnrecognizedActionError as isOldVersion } from 'next/navigation'
import { IconTrash, IconVideo } from '@tabler/icons-react'
import { deleteProjectImage, prepareProjectVideo, uploadVideoPart, finishVideo } from '@/app/actions/projects'
import { acceptsProjectVideo, MAX_PROXIED_VIDEO_BYTES } from '@/lib/project-video'
import { badMedia } from '@/lib/project-editor'
import { toast } from '@/lib/toast'
import { Button, Check, FileDrop } from '@/components/admin/ui'
import { problem } from '@/components/admin/old-version'
import { useConfirm } from '@/components/admin/ui/Confirm'
import { Group } from './Group'

/** En Windows algunos navegadores dejan `file.type` vacío en .mp4/.webm: deducimos por extensión. */
function resolveVideoType(file: File) {
  if (file.type) return file.type
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.mp4')) return 'video/mp4'
  if (lower.endsWith('.webm')) return 'video/webm'
  return ''
}

export function ProjectVideo({
  projectId,
  slug,
  videoId,
  beats,
}: {
  projectId?: number
  slug: string
  videoId?: number
  beats: string[]
}) {
  const router = useRouter()
  const [selected, select] = useState<{ file: File; url: string }>()
  useEffect(
    () => () => {
      if (selected) URL.revokeObjectURL(selected.url)
    },
    [selected],
  )
  const [checked, setChecked] = useState(false)
  const [pending, start] = useTransition()
  const [phase, setPhase] = useState('')
  const ask = useConfirm()
  const upload = (file: File) => {
    if (!projectId || !checked || pending) return
    const type = resolveVideoType(file)
    if (badMedia(file.name) || !acceptsProjectVideo(type, file.size)) {
      toast.error('Elige un MP4 o WebM de hasta 100 MB.')
      return
    }
    start(async () => {
      try {
        setPhase('Preparando la subida…')
        const prepared = await prepareProjectVideo(projectId, type, file.size)
        if (!prepared.key) throw new Error(prepared.error ?? 'No se pudo preparar el archivo.')
        try {
          for (let offset = 0; offset < file.size; offset += MAX_PROXIED_VIDEO_BYTES) {
            setPhase('Subiendo · ' + Math.floor((100 * offset) / file.size) + ' %')
            const data = new FormData()
            data.set('file', file.slice(offset, offset + MAX_PROXIED_VIDEO_BYTES))
            data.set('reviewed', 'true')
            await uploadVideoPart(projectId, prepared.key, offset / MAX_PROXIED_VIDEO_BYTES, data)
          }
        } catch (partError) {
          await finishVideo(projectId, prepared.key, file.size, true).catch(() => {})
          if (isOldVersion(partError)) throw partError
          throw new Error('Subida interrumpida. Comprueba el formato del archivo y la conexión.')
        }
        setPhase('Verificando el vídeo…')
        const result = await finishVideo(projectId, prepared.key, file.size)
        if (!result.success) throw new Error(result.error)
        select(undefined)
        setChecked(false)
        toast.success('Vídeo guardado en la galería.')
        router.refresh()
      } catch (error) {
        toast.error(problem(error, error instanceof Error ? error.message : 'Error al subir el vídeo.'))
      } finally {
        setPhase('')
      }
    })
  }
  return (
    <Group title="Vídeo de presentación" aria-label="Vídeo de presentación">
      <p>
        30 a 60 segundos. MP4 o WebM, hasta 100 MB. Al subirlo sustituye el vídeo anterior y se muestra de
        inmediato si el proyecto está publicado.
      </p>
      {beats.length > 0 && (
        <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted">
          {beats.map((beat, i) => (
            <li key={i}>{beat}</li>
          ))}
        </ol>
      )}
      {videoId && (
        <div className="space-y-3">
          <video
            className="aspect-video w-full rounded-lg border border-line bg-black"
            aria-label="Vídeo actual del proyecto"
            controls
            playsInline
            preload="none"
            src={`/api/project-video/${slug}/${videoId}`}
          />
          <Button
            size="sm"
            disabled={pending}
            icon={<IconTrash size={15} aria-hidden="true" />}
            onClick={() =>
              ask({
                title: '¿Quitar el vídeo de la galería?',
                description: 'Se borra el archivo y deja de verse en la web en este momento.',
                action: 'Quitar vídeo',
                danger: true,
                onConfirm: () =>
                  start(async () => {
                    try {
                      const result = await deleteProjectImage(videoId, slug)
                      if (result.success) router.refresh()
                      else toast.error(result.error ?? 'No se pudo quitar el vídeo.')
                    } catch (error) {
                      toast.error(problem(error, 'Error de conexión. Recarga la página antes de reintentar.'))
                    }
                  }),
              })
            }
          >
            Quitar vídeo
          </Button>
        </div>
      )}
      {!projectId ? (
        <p>Guarda el proyecto para habilitar la subida.</p>
      ) : (
        <>
          <FileDrop
            icon={IconVideo}
            title={selected ? selected.file.name : videoId ? 'Cambiar el vídeo' : 'Elegir un vídeo'}
            hint="Arrastra un MP4 o WebM o pulsa para elegirlo · hasta 100 MB"
            accept="video/mp4,video/webm,.mp4,.webm"
            disabled={pending}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              setChecked(false)
              if (!file) return
              if (badMedia(file.name) || !acceptsProjectVideo(resolveVideoType(file), file.size)) {
                select(undefined)
                toast.error('Revisa el nombre, tamaño y formato del vídeo.')
                return
              }
              select({ file, url: URL.createObjectURL(file) })
            }}
            aria-label="Elegir vídeo"
          />
          {selected && (
            <>
              <video
                className="w-full rounded-lg border border-line bg-black"
                controls
                playsInline
                src={selected.url}
                aria-label="Revisión local del vídeo"
              />
              <Check checked={checked} disabled={pending} onChange={(event) => setChecked(event.target.checked)}>
                He revisado la imagen y el audio. Solo hay datos ficticios y pantallas de usuario.
              </Check>
              <Button
                variant="primary"
                className="justify-self-start"
                disabled={!checked}
                pending={pending}
                onClick={() => upload(selected.file)}
              >
                {videoId ? 'Reemplazar vídeo' : 'Subir vídeo'}
              </Button>
            </>
          )}
          {phase && (
            <p role="status">
              {phase}
            </p>
          )}
        </>
      )}
    </Group>
  )
}
