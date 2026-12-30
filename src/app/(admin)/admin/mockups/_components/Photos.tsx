'use client'

/* eslint-disable @next/next/no-img-element -- thumbnails already at the size they are shown */

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { IconDots, IconLoader2, IconSearch, IconWorldSearch, IconX } from '@tabler/icons-react'
import { toast } from '@/lib/toast'
import { colorName, photoColors, photosLike, readPhotos, searchPhotos, type IndexedPhoto, type Photo } from '@/lib/mockup'
import { SearchesSpent, fetchPhoto, searchOpenverse } from './photo-sources'
import { Popover, WideButton, cx } from './ui'
import { useStudio } from './useStudio'

/** Photos added each time. */
const PAGE = 30
/** Further down the list they no longer look like the colour asked for. */
const ALIKE = 60
const SUBJECTS = ['Abstracto', 'Geométrico', 'Minimal', 'Dunas', 'Oscuro mate', 'Mar', 'Montaña', 'Noche', 'Ciudad']

const chip = 'h-[26px] px-2.5 flex items-center gap-1.5 rounded-[6px] bg-[var(--over)] text-[12px] transition-colors hover:bg-[var(--active)] active:scale-95'
const note = 'px-2 text-center text-[11px] leading-4 text-[var(--ink-3)]'

/** Search of photos for the backdrop, over the window it opens from. */
export function PhotoSearch({ open, onClose, anchor }: { open: boolean; onClose: () => void; anchor: RefObject<HTMLElement | null> }) {
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} side="under" width={280} title="Buscar una foto de fondo" bare>
      <SearchPanel />
    </Popover>
  )
}

type Web = { photos: Photo[]; page: number; more: boolean; status: 'idle' | 'busy' | 'done' | 'spent' | 'failed' }
const NO_WEB: Web = { photos: [], page: 0, more: true, status: 'idle' }

function SearchPanel() {
  const { palette, loadBackground } = useStudio()
  const [photos, setPhotos] = useState<IndexedPhoto[]>([])
  const [query, setQuery] = useState('')
  /** A suggested colour: its name says less than the colour itself. */
  const [color, setColor] = useState<string | null>(null)
  const [count, setCount] = useState(PAGE)
  const [web, setWeb] = useState(NO_WEB)
  const [picked, setPicked] = useState<{ id: string; busy: boolean } | null>(null)
  const lastPick = useRef(0)
  const scroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let gone = false
    import('@/lib/mockup/photos.json')
      .then((index) => !gone && setPhotos(readPhotos(index.default)))
      .catch(() => toast.error('No se ha podido abrir la selección de fotos.'))
    return () => {
      gone = true
    }
  }, [])

  const search = (text: string, exact: string | null = null) => {
    setQuery(text)
    setColor(exact)
    setCount(PAGE)
    setWeb(NO_WEB)
    scroll.current?.scrollTo({ top: 0 })
  }

  const words = query.trim()
  const matching = useMemo(() => photosLike(photos, photoColors(palette)), [photos, palette])
  const found = useMemo(() => (color ? photosLike(photos, [color]).slice(0, ALIKE) : words ? searchPhotos(matching, words) : matching), [color, words, photos, matching])
  /** One of each name: a screenshot can well have three greys. */
  const colors = useMemo(() => [...new Map(palette.map((hex) => [colorName(hex), hex]))], [palette])

  const searchWeb = async () => {
    const page = web.page + 1
    setWeb((w) => ({ ...w, status: 'busy' }))
    try {
      const answer = await searchOpenverse(words, page)
      setWeb((w) => ({ photos: [...w.photos, ...answer.photos.filter((p) => w.photos.every((o) => o.id !== p.id))], page, more: answer.more, status: 'done' }))
    } catch (error) {
      setWeb((w) => ({ ...w, status: error instanceof SearchesSpent ? 'spent' : 'failed' }))
    }
  }

  const pick = async (photo: Photo) => {
    const turn = ++lastPick.current
    const isLast = () => turn === lastPick.current
    setPicked({ id: photo.id, busy: true })
    try {
      const file = await fetchPhoto(photo)
      // Only the last one counts, however long the others take.
      if (isLast()) await loadBackground(file)
    } catch {
      if (isLast()) toast.error('No se ha podido traer la foto.')
    } finally {
      if (isLast()) setPicked({ id: photo.id, busy: false })
    }
  }

  return (
    <div className="flex flex-col h-[460px]">
      <div className="shrink-0 p-3 pb-2 flex items-center gap-1.5">
        <label className="h-9 flex-1 min-w-0 px-2.5 flex items-center gap-2 rounded-[8px] bg-[var(--over)] transition-shadow focus-within:shadow-[inset_0_0_0_1px_#555]">
          <IconSearch size={17} className="shrink-0 text-[var(--ink-3)]" />
          <input
            autoFocus
            type="text"
            value={query}
            placeholder="Buscar fotos"
            aria-label="Buscar fotos"
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && words && !color && found.length === 0 && web.status === 'idle') searchWeb()
            }}
            className="w-full min-w-0 bg-transparent text-[13px] placeholder:text-[var(--ink-3)] select-text"
            // The whole field shows the focus.
            style={{ outline: 'none' }}
          />
        </label>
        {query && (
          <button type="button" title="Borrar la búsqueda" aria-label="Borrar la búsqueda" onClick={() => search('')} className="size-9 shrink-0 grid place-items-center rounded-[6px] text-[var(--ink-2)] hover:bg-[var(--over)]">
            <IconX size={17} />
          </button>
        )}
      </div>

      <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-3 grid grid-cols-1 gap-3 content-start [scrollbar-width:none]">
        {!query && (
          <>
            <h3 className="pt-1 text-center text-[12px] text-[var(--ink-3)]">Sugerencias</h3>
            {colors.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {colors.map(([name, hex]) => (
                  <button key={hex} type="button" onClick={() => search(name, hex)} className={chip}>
                    <span className="size-2.5 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)]" style={{ background: hex }} />
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-1.5">
              {SUBJECTS.map((subject) => (
                <button key={subject} type="button" onClick={() => search(subject)} className={chip}>
                  {subject}
                </button>
              ))}
            </div>
            <h3 className="pt-1 text-center text-[12px] text-[var(--ink-3)]">{colors.length > 0 ? 'A juego con tu captura' : 'Selección'}</h3>
          </>
        )}

        {query && photos.length > 0 && found.length === 0 && <p className={note}>La selección no tiene nada con esas palabras.</p>}
        <PhotoColumns photos={found.slice(0, count)} picked={picked} onPick={pick} />
        {found.length > count && (
          <WideButton onClick={() => setCount(count + PAGE)}>
            <IconDots size={16} /> Más
          </WideButton>
        )}

        {words && !color && (
          <>
            {web.photos.length > 0 && <h3 className="text-center text-[12px] text-[var(--ink-3)]">En Openverse</h3>}
            <PhotoColumns photos={web.photos} picked={picked} onPick={pick} />
            {web.status === 'spent' && <p className={note}>Openverse solo admite 10 búsquedas al día y ya no quedan.</p>}
            {web.status === 'failed' && <p className={note}>Openverse no responde ahora mismo.</p>}
            {web.status === 'done' && web.photos.length === 0 && <p className={note}>Openverse tampoco tiene nada. Prueba en inglés.</p>}
            {web.status !== 'spent' && web.more && (
              <WideButton disabled={web.status === 'busy'} onClick={searchWeb} title="Fotos de uso libre. Admite 10 búsquedas al día y encuentra más en inglés.">
                {web.status === 'busy' ? <IconLoader2 size={16} className="animate-spin" /> : <IconWorldSearch size={16} />}
                <span className="truncate">{web.photos.length > 0 ? 'Más de Openverse' : `Buscar «${words}» en Openverse`}</span>
              </WideButton>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** Three columns, each photo whole and in the shortest of them. */
function PhotoColumns({ photos, picked, onPick }: { photos: Photo[]; picked: { id: string; busy: boolean } | null; onPick: (photo: Photo) => void }) {
  const columns = useMemo(() => {
    const all = [0, 1, 2].map(() => ({ height: 0, photos: [] as Photo[] }))
    for (const photo of photos) {
      const shortest = all.reduce((a, b) => (b.height < a.height ? b : a))
      shortest.photos.push(photo)
      shortest.height += 1 / photo.aspect + 0.1
    }
    return all
  }, [photos])
  if (photos.length === 0) return null
  return (
    <div className="grid grid-cols-3 items-start gap-2">
      {columns.map((column, i) => (
        <div key={i} className="grid gap-2">
          {column.photos.map((photo) => (
            <PhotoTile key={photo.id} photo={photo} state={picked?.id !== photo.id ? 'free' : picked.busy ? 'busy' : 'chosen'} onPick={() => onPick(photo)} />
          ))}
        </div>
      ))}
    </div>
  )
}

function PhotoTile({ photo, state, onPick }: { photo: Photo; state: 'free' | 'busy' | 'chosen'; onPick: () => void }) {
  return (
    <div className={cx('group relative overflow-hidden rounded-[4px] bg-[var(--over)]', state === 'chosen' && 'shadow-[0_0_0_2px_var(--panel),0_0_0_3.5px_#f0f0f0]')} style={{ aspectRatio: photo.aspect }}>
      <button type="button" aria-label={`Foto de ${photo.author}`} aria-pressed={state === 'chosen'} onClick={onPick} className="absolute inset-0 hover:brightness-110">
        <img src={photo.thumb} alt="" loading="lazy" decoding="async" draggable={false} className="w-full h-full object-cover" />
      </button>
      {state === 'busy' && (
        <span role="status" aria-label="Trayendo la foto" className="absolute inset-0 grid place-items-center bg-black/50 pointer-events-none">
          <IconLoader2 size={18} className="animate-spin text-white" />
        </span>
      )}
      <a
        href={photo.link}
        target="_blank"
        rel="noreferrer"
        title={`Foto de ${photo.author}: ver el original`}
        className="absolute inset-x-1 bottom-1 px-1.5 truncate rounded-[4px] bg-black/75 text-[10px] leading-[17px] text-white opacity-0 transition-opacity hover:underline focus-visible:opacity-100 group-hover:opacity-100"
      >
        {photo.author}
      </a>
    </div>
  )
}
