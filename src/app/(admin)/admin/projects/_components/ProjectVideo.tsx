'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteProjectImage, prepareProjectVideo, uploadVideoPart, finishVideo } from '@/app/actions/projects'
import { acceptsProjectVideo, MAX_PROXIED_VIDEO_BYTES } from '@/lib/project-video'
import { badMedia } from '@/lib/project-editor'
import { toast } from '@/lib/toast'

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
  const upload = (file: File) => {
    if (!projectId || !checked || pending) return
    const type =
      file.type ||
      (file.name.toLowerCase().endsWith('.mp4')
        ? 'video/mp4'
        : file.name.toLowerCase().endsWith('.webm')
          ? 'video/webm'
          : '')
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
        } catch {
          await finishVideo(projectId, prepared.key, file.size, true)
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
        toast.error(error instanceof Error ? error.message : 'Error al subir el vídeo.')
      } finally {
        setPhase('')
      }
    })
  }
  return (
    <section className="space-y-2 border-t border-white/10 pt-4" aria-label="Vídeo de presentación">
      <h2 className="text-sm font-semibold">Vídeo de presentación</h2>
      <p className="text-xs text-gray-400">
        30 a 60 segundos. MP4 o WebM, hasta 100 MB. Al subirlo sustituye el vídeo anterior y se muestra de
        inmediato si el proyecto está publicado.
      </p>
      {beats.length > 0 && (
        <ol className="list-decimal space-y-1 pl-5 text-xs text-gray-300">
          {beats.map((beat, i) => (
            <li key={i}>{beat}</li>
          ))}
        </ol>
      )}
      {videoId && (
        <div className="space-y-2">
          <video
            className="w-full max-w-sm rounded-md bg-black"
            aria-label="Vídeo actual del proyecto"
            controls
            playsInline
            preload="none"
            src={`/api/project-video/${slug}/${videoId}`}
          />
          <button
            type="button"
            className="text-xs text-red-400"
            disabled={pending}
            onClick={() =>
              start(async () => {
                if (!window.confirm('¿Quitar el vídeo de la galería?')) return
                const result = await deleteProjectImage(videoId, slug)
                if (result.success) router.refresh()
                else toast.error(result.error ?? 'No se pudo quitar el vídeo.')
              })
            }
          >
            Quitar vídeo
          </button>
        </div>
      )}
      {!projectId ? (
        <p className="text-xs text-gray-400">Guarda el proyecto para habilitar la subida.</p>
      ) : (
        <>
          <input
            type="file"
            accept="video/mp4,video/webm,.mp4,.webm"
            disabled={pending}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              setChecked(false)
              if (!file) return
              if (badMedia(file.name) || !acceptsProjectVideo(file.type, file.size)) {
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
                className="w-full rounded-lg bg-black"
                controls
                playsInline
                src={selected.url}
                aria-label="Revisión local del vídeo"
              />
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={pending}
                  onChange={(event) => setChecked(event.target.checked)}
                />
                He revisado la imagen y el audio. Solo hay datos ficticios y pantallas de usuario.
              </label>
              <button disabled={!checked || pending} onClick={() => upload(selected.file)}>
                {videoId ? 'Reemplazar vídeo' : 'Subir vídeo'}
              </button>
            </>
          )}
          {phase && (
            <p className="text-xs text-gray-300" role="status">
              {phase}
            </p>
          )}
        </>
      )}
    </section>
  )
}
