'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { IconArrowUp, IconArrowDown, IconStar, IconTrash } from '@tabler/icons-react'
import { deleteLibraryImages, uploadReviewedImage } from '@/app/actions/projects'
import { badMedia, type Asset, type Edition } from '@/lib/project-editor'
import { toast } from '@/lib/toast'
import s from './editor.module.css'

// El archivo sigue en el navegador hasta que se revisa el lote completo.
function PendingImage({
  file,
  disabled,
  approve,
  remove,
}: {
  file: File
  disabled: boolean
  approve: () => void
  remove: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    image.current!.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <>
      <button disabled={disabled} onClick={() => dialog.current?.showModal()}>
        Revisar
      </button>
      <dialog ref={dialog} className={s.dialog}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={image} alt={file.name} onLoad={() => setLoaded(true)} />
        <div className={s.row}>
          <button onClick={() => dialog.current?.close()}>Cerrar</button>
          <button onClick={remove}>Descartar</button>
          <button
            className={s.primary}
            disabled={!loaded}
            onClick={() => {
              approve()
              dialog.current?.close()
            }}
          >
            Sin datos privados · Aprobar
          </button>
        </div>
      </dialog>
    </>
  )
}

type Album = Edition['album']
export function ProjectMedia({
  id,
  assets,
  album,
  change,
  refresh,
  coverUrl,
  savedCoverUrl,
  chooseCover,
}: {
  coverUrl?: string | null
  savedCoverUrl?: string | null
  chooseCover?: (id: number) => void
  id?: number
  assets: Asset[]
  album: Album
  change: (album: Album) => void
  refresh: () => void
}) {
  const [busy, start] = useTransition()
  const [kind, setKind] = useState<'content' | 'mockup'>('content')
  const [files, setFiles] = useState<File[]>([])
  const [approved, approve] = useState<File[]>([])
  const [review, setReview] = useState<number>()
  const images = assets.filter((a) => ['content', 'mockup'].includes(a.kind))
  const [selection, select] = useState<number[]>([])
  const chosen = images.filter((a) => selection.includes(a.id))
  const listed = new Set(album.map((item) => item.id))
  const eligible = (a: Asset) => !badMedia(a.key.replace(/\d{6,}/g, ''))
  const additions = chosen.filter((a) => !listed.has(a.id) && eligible(a))
  const included = chosen.filter((a) => listed.has(a.id))
  const blocked = chosen.length - additions.length - included.length
  const all = images.length > 0 && chosen.length === images.length
  function addBatch() {
    if (
      !additions.length ||
      !confirm(
        '¿Has revisado las ' +
          additions.length +
          ' imágenes que vas a añadir? Confirma que no muestran pantallas internas ni datos privados.',
      )
    )
      return
    change([...album, ...additions.map((a) => ({ id: a.id, caption: '' }))])
    select([])
    toast.success('Selección añadida. Guarda el proyecto para aplicar los cambios.')
  }
  function removeBatch() {
    change(album.filter((item) => !selection.includes(item.id)))
    select([])
    toast.success('Retiradas de la ficha. Guarda para aplicar los cambios.')
  }
  function erase(ids: number[]) {
    if (!id || busy || !ids.length) return
    if (images.some((a) => ids.includes(a.id) && (a.url === coverUrl || a.url === savedCoverUrl)))
      return void toast.error('Para borrar la portada, elige otra y guarda el proyecto primero.')
    const count = ids.length === 1 ? 'esta imagen' : 'estas ' + ids.length + ' imágenes'
    if (
      !confirm(
        '¿Borrar definitivamente ' +
          count +
          ' de la biblioteca? También se eliminarán de la ficha publicada de inmediato. Esta acción no se puede deshacer.',
      )
    )
      return
    start(async () => {
      try {
        const result = await deleteLibraryImages(id, ids)
        if (!result.success) return void toast.error(result.error ?? 'No se pudo borrar.')
        change(album.filter((item) => !ids.includes(item.id)))
        select([])
        setReview(undefined)
        if (result.warning) toast.error(result.warning)
        else toast.success(ids.length === 1 ? 'Imagen eliminada.' : ids.length + ' imágenes eliminadas.')
        refresh()
      } catch {
        toast.error('Error de conexión. Comprueba la biblioteca antes de reintentar.')
      }
    })
  }
  const upload = () =>
    start(async () => {
      if (!id || files.some((file) => !approved.includes(file))) return
      try {
        for (const file of files) {
          const data = new FormData()
          data.set('file', file)
          data.set('reviewed', 'true')
          const result = await uploadReviewedImage(id, kind, data)
          if (result.error) return void toast.error(result.error)
          setFiles((current) => current.filter((f) => f !== file))
        }
        toast.success('Archivos en la biblioteca. Selecciona los que se verán en la ficha.')
      } catch {
        toast.error('No se pudo completar la subida.')
      } finally {
        refresh()
      }
    })
  if (!id) return <p>Guarda la ficha como borrador para preparar la sesión del agente o subir capturas.</p>
  return (
    <>
      <h3>Imágenes y mockups</h3>
      <div className={s.segment}>
        <button aria-pressed={kind === 'content'} onClick={() => setKind('content')}>
          Captura
        </button>
        <button aria-pressed={kind === 'mockup'} onClick={() => setKind('mockup')}>
          Mockup
        </button>
      </div>
      <p>
        Sube solo vistas del producto con datos de prueba. Los archivos se alojan en una URL pública. Máximo 4 MB
        por imagen.
      </p>
      <input
        type="file"
        multiple
        accept="image/png,image/webp,image/jpeg,image/avif"
        disabled={busy}
        onChange={(e) => {
          const list = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (list.some((f) => f.size > 4000000 || badMedia(f.name)))
            return void toast.error('Hay archivos grandes o de uso interno. Revisa la selección.')
          approve([])
          setFiles(list)
        }}
      />
      {!!files.length && (
        <>
          {files.map((file, i) => (
            <div className={s.row} key={file.name + '-' + file.lastModified + '-' + i}>
              <p style={{ flex: 1 }}>
                {approved.includes(file) ? '✓ ' : ''}
                {file.name}
              </p>
              <PendingImage
                file={file}
                disabled={busy}
                approve={() => approve((old) => Array.from(new Set([...old, file])))}
                remove={() => setFiles((old) => old.filter((f) => f !== file))}
              />
            </div>
          ))}
          <button disabled={busy || files.some((file) => !approved.includes(file))} onClick={upload}>
            {busy ? 'Subiendo…' : 'Subir a la biblioteca · ' + files.length}
          </button>
        </>
      )}
      <h3>En la ficha · {album.length}</h3>
      {album.map((entry, i) => {
        const move = (j: number) => {
          const copy = album.slice()
          copy.splice(i, 1)
          copy.splice(j, 0, entry)
          change(copy)
        }
        return (
          <fieldset disabled={busy} key={entry.id} className={s.row}>
            <input
              aria-label={'Pie de imagen ' + (i + 1)}
              value={entry.caption}
              maxLength={80}
              placeholder="Pie de imagen"
              onChange={(e) => change(album.map((a) => (a === entry ? { ...a, caption: e.target.value } : a)))}
            />
            <button aria-label="Subir posición" disabled={!i} onClick={() => move(i - 1)}>
              <IconArrowUp size={15} />
            </button>
            <button aria-label="Bajar posición" disabled={i === album.length - 1} onClick={() => move(i + 1)}>
              <IconArrowDown size={15} />
            </button>
            <button onClick={() => change(album.filter((a) => a !== entry))}>Quitar</button>
          </fieldset>
        )
      })}
      <section className={s.library}>
        <div className={s.batch}>
          <div className={s.row}>
            <strong>Biblioteca · {images.length}</strong>
            {!!images.length && (
              <button disabled={busy} onClick={() => select(all ? [] : images.map((a) => a.id))}>
                {all ? 'Deseleccionar todas' : 'Seleccionar todas'}
              </button>
            )}
          </div>
          {!!chosen.length && (
            <>
              <div className={s.row}>
                <span role="status">
                  {chosen.length} de {images.length} seleccionadas
                </span>
                <button disabled={busy} onClick={() => select([])}>
                  Cancelar
                </button>
              </div>
              <div className={s.actions}>
                <button disabled={busy || !additions.length} onClick={addBatch}>
                  Añadir a la ficha · {additions.length}
                </button>
                <button disabled={busy || !included.length} onClick={removeBatch}>
                  Quitar de la ficha · {included.length}
                </button>
                <button disabled={busy} className={s.danger} onClick={() => erase(chosen.map((a) => a.id))}>
                  <IconTrash size={15} />
                  Borrar · {chosen.length}
                </button>
              </div>
              {blocked > 0 && <p>{blocked} excluidas de la publicación por posibles datos privados.</p>}
            </>
          )}
        </div>
        {!!images.length && (
          <p>Marca las casillas para seleccionar. Pulsa una imagen para verla en grande antes de incluirla.</p>
        )}
        <div className={s.grid}>
          {images.map((a, i) => {
            const index = album.findIndex((item) => item.id === a.id)
            const checked = selection.includes(a.id)
            const active = a.url === coverUrl
            return (
              <div key={a.id} className={s.tile}>
                <button disabled={busy} data-selected={checked} onClick={() => setReview(a.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" src={a.url} alt={'Revisar imagen ' + (i + 1)} />
                  <span>{index >= 0 ? 'Ficha · ' + (index + 1) : a.kind === 'mockup' ? 'Mockup' : 'Captura'}</span>
                </button>
                <label>
                  <input
                    type="checkbox"
                    aria-label={'Seleccionar imagen ' + (i + 1)}
                    disabled={busy}
                    checked={checked}
                    onChange={() => select((prev) => (checked ? prev.filter((n) => n !== a.id) : [...prev, a.id]))}
                  />
                </label>
                {chooseCover && eligible(a) && (
                  <button
                    className={s.coverChoice}
                    aria-label={'Usar imagen ' + (i + 1) + ' como portada'}
                    aria-pressed={active}
                    title={active ? 'Portada actual' : 'Usar como portada'}
                    disabled={busy}
                    onClick={() => {
                      if (active) return
                      if (index < 0 && !confirm('¿Confirmas que esta imagen está libre de datos privados y puede usarse como portada?')) return
                      chooseCover(a.id)
                    }}
                  >
                    <IconStar size={15} fill={active ? 'currentColor' : 'none'} />
                    {active && 'Portada'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
      {images
        .filter((a) => a.id === review)
        .map((a) => (
          <dialog
            key={a.id}
            className={s.dialog}
            ref={(el) => {
              if (el && !el.open) el.showModal()
            }}
            onCancel={() => setReview(undefined)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt="Revisión de la imagen completa" />
            <div className={s.row}>
              <button onClick={() => setReview(undefined)}>Cerrar</button>
              {chooseCover && eligible(a) && (
                <button disabled={busy || a.url === coverUrl} onClick={() => {
                  chooseCover(a.id)
                  setReview(undefined)
                }}>
                  {a.url === coverUrl ? 'Portada actual' : 'Sin datos privados · Usar de portada'}
                </button>
              )}
              {!album.some((item) => item.id === a.id) && (
                <button
                  className={s.primary}
                  disabled={busy || !eligible(a)}
                  onClick={() => {
                    change([...album, { id: a.id, caption: '' }])
                    setReview(undefined)
                  }}
                >
                  Sin datos privados · Añadir a la ficha
                </button>
              )}
              <button disabled={busy} aria-label="Eliminar de la biblioteca" onClick={() => erase([a.id])}>
                <IconTrash size={16} />
              </button>
            </div>
          </dialog>
        ))}
    </>
  )
}
