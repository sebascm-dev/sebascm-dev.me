'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { IconArrowUp, IconArrowDown, IconPhotoUp, IconStar, IconTrash, IconX } from '@tabler/icons-react'
import { deleteLibraryImages, uploadReviewedImage } from '@/app/actions/projects'
import { badMedia, type Asset, type Edition } from '@/lib/project-editor'
import { toast } from '@/lib/toast'
import { Button, FileDrop, Status, inputClass, segmentedClass } from '@/components/admin/ui'
import { problem } from '@/components/admin/old-version'
import { useConfirm } from '@/components/admin/ui/Confirm'
import { Group } from './Group'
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
      <Button size="sm" disabled={disabled} onClick={() => dialog.current?.showModal()}>
        Revisar
      </Button>
      <dialog ref={dialog} className={s.dialog}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={image} alt={file.name} onLoad={() => setLoaded(true)} />
        <div className={s.dialogActions}>
          <Button onClick={() => dialog.current?.close()}>Cerrar</Button>
          <Button onClick={remove}>Descartar</Button>
          <Button
            variant="primary"
            disabled={!loaded}
            onClick={() => {
              approve()
              dialog.current?.close()
            }}
          >
            Sin datos privados · Aprobar
          </Button>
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
  const ask = useConfirm()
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
    if (!additions.length) return
    ask({
      title: additions.length === 1 ? '¿Has revisado la imagen?' : '¿Has revisado las ' + additions.length + ' imágenes?',
      description: 'Confirma que no muestran pantallas internas ni datos privados: se verán en la web.',
      action: 'Añadir a la ficha',
      onConfirm: () => {
        change([...album, ...additions.map((a) => ({ id: a.id, caption: '' }))])
        select([])
        toast.success('Selección añadida. Guarda el proyecto para aplicar los cambios.')
      },
    })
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
    ask({
      title: ids.length === 1 ? '¿Borrar esta imagen?' : '¿Borrar estas ' + ids.length + ' imágenes?',
      description:
        'Se borran de la biblioteca y desaparecen de la ficha publicada en este momento. No se puede deshacer.',
      action: ids.length === 1 ? 'Borrar imagen' : 'Borrar ' + ids.length + ' imágenes',
      danger: true,
      onConfirm: () =>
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
          } catch (error) {
            toast.error(problem(error, 'Error de conexión. Comprueba la biblioteca antes de reintentar.'))
          }
        }),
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
      } catch (error) {
        toast.error(problem(error, 'No se pudo completar la subida.'))
      } finally {
        refresh()
      }
    })
  if (!id)
    return (
      <Group title="Imágenes y mockups">
        <p>Guarda la ficha como borrador para preparar la sesión del agente o subir capturas.</p>
      </Group>
    )
  return (
    <>
      <Group
        title="Añadir imágenes"
        aside={
          <div className={segmentedClass} role="group" aria-label="Qué se sube">
            <button type="button" aria-pressed={kind === 'content'} onClick={() => setKind('content')}>
              Captura
            </button>
            <button type="button" aria-pressed={kind === 'mockup'} onClick={() => setKind('mockup')}>
              Mockup
            </button>
          </div>
        }
      >
        <FileDrop
          icon={IconPhotoUp}
          title={kind === 'content' ? 'Elegir capturas' : 'Elegir mockups'}
          hint="Arrastra una o varias, o pulsa para elegirlas · hasta 4 MB cada una"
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
        <p>Sube solo vistas del producto con datos de prueba: los archivos se alojan en una dirección pública.</p>
        {!!files.length && (
          <div className={s.box}>
            {files.map((file, i) => (
              <div className={s.row} key={file.name + '-' + file.lastModified + '-' + i}>
                <Status tone={approved.includes(file) ? 'ok' : 'warn'} className="min-w-0 flex-1">
                  <span className="truncate">{file.name}</span>
                </Status>
                <PendingImage
                  file={file}
                  disabled={busy}
                  approve={() => approve((old) => Array.from(new Set([...old, file])))}
                  remove={() => setFiles((old) => old.filter((f) => f !== file))}
                />
              </div>
            ))}
            <Button
              variant="primary"
              className="justify-self-start"
              disabled={files.some((file) => !approved.includes(file))}
              pending={busy}
              onClick={upload}
            >
              {busy ? 'Subiendo…' : 'Subir a la biblioteca · ' + files.length}
            </Button>
          </div>
        )}
      </Group>

      <Group title={'En la ficha · ' + album.length}>
        {!album.length && <p>Todavía no hay ninguna. Selecciónalas en la biblioteca de abajo.</p>}
        {!!album.length && (
          <div className="grid gap-2">
            {album.map((entry, i) => {
              const move = (j: number) => {
                const copy = album.slice()
                copy.splice(i, 1)
                copy.splice(j, 0, entry)
                change(copy)
              }
              const asset = images.find((a) => a.id === entry.id)
              return (
                <fieldset disabled={busy} key={entry.id} className={s.row}>
                  {asset ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={s.thumb} src={asset.url} alt="" loading="lazy" />
                  ) : (
                    <span className={s.thumb} />
                  )}
                  <input
                    className={inputClass}
                    aria-label={'Pie de imagen ' + (i + 1)}
                    value={entry.caption}
                    maxLength={80}
                    placeholder="Pie de imagen"
                    onChange={(e) => change(album.map((a) => (a === entry ? { ...a, caption: e.target.value } : a)))}
                  />
                  <span className="flex shrink-0">
                    <Button variant="ghost" size="sm" square aria-label="Subir posición" disabled={!i} onClick={() => move(i - 1)}>
                      <IconArrowUp size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      square
                      aria-label="Bajar posición"
                      disabled={i === album.length - 1}
                      onClick={() => move(i + 1)}
                    >
                      <IconArrowDown size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      square
                      title="Quitar de la ficha"
                      aria-label={'Quitar de la ficha la imagen ' + (i + 1)}
                      onClick={() => change(album.filter((a) => a !== entry))}
                    >
                      <IconX size={15} />
                    </Button>
                  </span>
                </fieldset>
              )
            })}
          </div>
        )}
      </Group>

      <Group
        title={'Biblioteca · ' + images.length}
        aside={
          !!images.length && (
            <Button variant="ghost" size="sm" className="-mr-2.5" disabled={busy} onClick={() => select(all ? [] : images.map((a) => a.id))}>
              {all ? 'Deseleccionar todas' : 'Seleccionar todas'}
            </Button>
          )
        }
      >
        {!!chosen.length && (
          <div className={s.batch}>
            <div className={s.row}>
              <span role="status" className="text-[13px]">
                {chosen.length} de {images.length} seleccionadas
              </span>
              <Button variant="ghost" size="sm" className="-mr-2.5" disabled={busy} onClick={() => select([])}>
                Cancelar
              </Button>
            </div>
            <div className={s.actions}>
              <Button size="sm" disabled={busy || !additions.length} onClick={addBatch}>
                Añadir a la ficha · {additions.length}
              </Button>
              <Button size="sm" disabled={busy || !included.length} onClick={removeBatch}>
                Quitar de la ficha · {included.length}
              </Button>
              <Button
                size="sm"
                className="text-bad"
                disabled={busy}
                onClick={() => erase(chosen.map((a) => a.id))}
                icon={<IconTrash size={15} aria-hidden="true" />}
              >
                Borrar · {chosen.length}
              </Button>
            </div>
            {blocked > 0 && <p>{blocked} excluidas de la publicación por posibles datos privados.</p>}
          </div>
        )}
        <p>
          {images.length
            ? 'Marca las casillas para seleccionar varias, o pulsa una imagen para verla en grande.'
            : 'Aquí aparecerán las capturas y los mockups que subas.'}
        </p>
        {!!images.length && (
          <div className={s.grid}>
            {images.map((a, i) => {
              const index = album.findIndex((item) => item.id === a.id)
              const checked = selection.includes(a.id)
              const active = a.url === coverUrl
              return (
                <div key={a.id} className={s.tile}>
                  <button
                    type="button"
                    className={s.shot}
                    disabled={busy}
                    data-selected={checked}
                    onClick={() => setReview(a.id)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" src={a.url} alt={'Revisar imagen ' + (i + 1)} />
                    <span>{index >= 0 ? 'Ficha · ' + (index + 1) : a.kind === 'mockup' ? 'Mockup' : 'Captura'}</span>
                  </button>
                  <label className={s.pick}>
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
                      type="button"
                      className={s.coverChoice}
                      aria-label={'Usar imagen ' + (i + 1) + ' como portada'}
                      aria-pressed={active}
                      title={active ? 'Portada actual' : 'Usar como portada'}
                      disabled={busy}
                      onClick={() => {
                        if (active) return
                        if (index >= 0) return chooseCover(a.id)
                        ask({
                          title: '¿Usar esta imagen de portada?',
                          description: 'Confirma que está libre de datos privados: se verá en la web.',
                          action: 'Usar de portada',
                          onConfirm: () => chooseCover(a.id),
                        })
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
        )}
      </Group>
      {images
        .filter((a) => a.id === review)
        .map((a) => (
          <dialog
            key={a.id}
            className={s.dialog}
            ref={(el) => {
              if (el && !el.open) el.showModal()
            }}
            onClose={() => setReview(undefined)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt="Revisión de la imagen completa" />
            <div className={s.dialogActions}>
              <Button onClick={() => setReview(undefined)}>Cerrar</Button>
              <Button
                square
                disabled={busy}
                title="Eliminar de la biblioteca"
                aria-label="Eliminar de la biblioteca"
                onClick={() => erase([a.id])}
              >
                <IconTrash size={16} />
              </Button>
              {chooseCover && eligible(a) && (
                <Button
                  disabled={busy || a.url === coverUrl}
                  onClick={() => {
                    chooseCover(a.id)
                    setReview(undefined)
                  }}
                >
                  {a.url === coverUrl ? 'Portada actual' : 'Sin datos privados · Usar de portada'}
                </Button>
              )}
              {!album.some((item) => item.id === a.id) && (
                <Button
                  variant="primary"
                  disabled={busy || !eligible(a)}
                  onClick={() => {
                    change([...album, { id: a.id, caption: '' }])
                    setReview(undefined)
                  }}
                >
                  Sin datos privados · Añadir a la ficha
                </Button>
              )}
            </div>
          </dialog>
        ))}
    </>
  )
}
