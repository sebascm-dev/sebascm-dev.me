'use client'

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import Image from 'next/image'
import {
  IconMaximize,
  IconX,
  IconChevronLeft,
  IconChevronRight,
  IconDeviceDesktop,
  IconPlayerPlay,
  IconPlayerPause,
  IconVolume,
  IconVolumeOff,
} from '@tabler/icons-react'
import type { GalleryItem } from '@/lib/public-project'
import type { GroveTheme } from '@/lib/project-plot'
import { neighbor, useGallerySwipe } from './useGallerySwipe'
import { useThumbStrip } from './useThumbStrip'
import { holdCover } from './camera'
import styles from './project-sheet.module.css'

const VISIBLE_DESKTOP = 4
const VISIBLE_MOBILE = 3
const FRAME_SIZES = '(min-width: 701px) and (min-height: 591px) 55vw, 96vw'
const GalleryContext = createContext<{ selected: number; select: (i: number) => void } | null>(null)
export const useGallery = () => useContext(GalleryContext)!

// Evita pedir archivos directos a *.r2.dev desde el navegador (sin Cache-Control y en IPs anycast de Cloudflare).
function sameOriginMedia(src: string) {
  try {
    const url = new URL(src)
    if (url.hostname.endsWith('.r2.dev') && url.pathname.length > 1) {
      return `/api/images${url.pathname}`
    }
  } catch {
    // Ruta relativa: se mantiene tal cual.
  }
  return src
}

function activeImage(pane: HTMLElement | null, trigger: HTMLElement | null, index: number) {
  const candidates = pane?.querySelectorAll<HTMLImageElement>(`[data-slide="${index}"] img`) ?? []
  for (const image of candidates) {
    if (image.naturalWidth > 0 && image.naturalHeight > 0) return image
  }
  return trigger?.parentElement?.querySelector<HTMLImageElement>('img[aria-hidden="false"]') ?? null
}

function visibleImageBox(container: HTMLElement, image: HTMLImageElement | null) {
  const box = container.getBoundingClientRect()
  if (!image?.naturalWidth || !image.naturalHeight || !box.width || !box.height) return box
  const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    right: box.left + (box.width + width) / 2,
    bottom: box.top + (box.height + height) / 2,
    width,
    height,
  }
}

function useOpeningFrame(enabled = true) {
  const ref = useRef<HTMLVideoElement>(null)
  const started = useRef(false)
  useLayoutEffect(() => {
    if (!enabled) return
    const video = ref.current!
    const showFrame = () => {
      if (!started.current && video.paused && video.duration > 0) {
        video.currentTime = Math.min(0.1, video.duration / 3)
      }
    }
    if (video.readyState >= 1) showFrame()
    else video.addEventListener('loadedmetadata', showFrame, { once: true })
    return () => video.removeEventListener('loadedmetadata', showFrame)
  }, [enabled])
  function start() {
    const video = ref.current
    // El fotograma de muestra nunca debe cortar el inicio de la locución.
    if (video && !started.current && video.readyState >= 1) video.currentTime = 0
    started.current = true
  }
  return { ref, start }
}

function VideoThumbnail({ src }: { src: string }) {
  const { ref } = useOpeningFrame()
  return (
    <>
      <video ref={ref} src={src} muted playsInline preload="metadata" aria-hidden="true" />
      <IconPlayerPlay className={styles.thumbPlay} size={24} aria-hidden="true" />
    </>
  )
}

function ProjectVideo({ src, poster, active }: { src: string; poster?: string; active: boolean }) {
  const { ref, start } = useOpeningFrame(active)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    const video = ref.current
    if (!active && video && !video.paused) video.pause()
  }, [active, ref])
  const toggle = () => {
    const video = ref.current
    if (!video) return
    if (!video.paused) return video.pause()
    if (failed) {
      setFailed(false)
      video.load()
    }
    start()
    void video.play().catch((error) => {
      if (error.name !== 'AbortError') setFailed(true)
    })
  }
  return (
    <div className={styles.player} data-playing={playing}>
      <video
        ref={ref}
        src={src}
        aria-hidden={active ? undefined : true}
        poster={active && !ready && poster ? sameOriginMedia(poster) : undefined}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload={active ? 'metadata' : 'none'}
        aria-label="Vídeo de presentación"
        className={styles.capture}
        onSeeked={() => setReady(true)}
        onPlaying={() => {
          setPlaying(true)
          setReady(true)
        }}
        onPause={() => setPlaying(false)}
        onVolumeChange={({ currentTarget }) => setMuted(currentTarget.muted)}
        onError={() => {
          setFailed(true)
          setPlaying(false)
        }}
      />
      <button
        type="button"
        className={styles.play}
        onClick={toggle}
        aria-label={failed ? 'Reintentar vídeo' : playing ? 'Pausar vídeo' : 'Reproducir vídeo'}
      >
        <span>{playing ? <IconPlayerPause /> : <IconPlayerPlay />}</span>
        {failed && <small>No se pudo cargar. Pulsa para reintentar.</small>}
      </button>
      <button
        type="button"
        className={styles.sound}
        aria-label={muted ? 'Activar sonido' : 'Silenciar'}
        onClick={() => {
          if (ref.current) ref.current.muted = !ref.current.muted
        }}
      >
        {muted ? <IconVolumeOff /> : <IconVolume />}
      </button>
    </div>
  )
}

function ImageZoom({ media, index }: { media: GalleryItem[]; index: number }) {
  const { label } = media[index]
  const prev1 = neighbor(media, index, -1, true)
  const next1 = neighbor(media, index, 1, true)
  const prev2 = neighbor(media, prev1, -1, true)
  const next2 = neighbor(media, next1, 1, true)
  const near = new Set([prev1, next1])
  const preload = new Set([prev1, next1, prev2, next2])
  const ref = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(false)
  const [hiding, setHiding] = useState(false)
  const [hintTop, setHintTop] = useState<number | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

  const syncHint = useCallback(() => {
    const pane = scroll.current
    if (!pane) return
    const image = activeImage(pane, trigger.current, index)
    if (!image?.naturalWidth || !image.naturalHeight) return
    const visible = visibleImageBox(pane, image)
    if (visible.height > 0) setHintTop(Math.round(visible.bottom - pane.getBoundingClientRect().top + 14))
  }, [index])

  // Both boxes use object-fit: contain. Map the visible pixels, not the letterboxing.
  function transition(entering: boolean) {
    const dialog = ref.current!
    const pane = scroll.current!
    const picture = pane.firstElementChild as HTMLElement
    const image = trigger.current!.parentElement!.querySelector<HTMLImageElement>('img[aria-hidden="false"]')!
    const win = dialog.ownerDocument.defaultView
    if (!picture.animate || !win || win.matchMedia('(prefers-reduced-motion: reduce)').matches || !image?.naturalWidth) {
      if (!entering) dialog.close()
      return
    }
    const transform = win.getComputedStyle(picture).transform
    const shade = win.getComputedStyle(pane).backgroundColor
    // On a quick reversal, measure the untransformed destination before the next paint.
    for (const element of [picture, pane]) {
      for (const animation of element.getAnimations()) animation.cancel()
    }
    const frame = trigger.current!.getBoundingClientRect()
    const live = picture.getBoundingClientRect()
    const fit = (box: DOMRect) => Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight)
    const scale = fit(frame) / fit(live)
    const x = frame.left + frame.width / 2 - live.left - live.width / 2
    const y = frame.top + frame.height / 2 - live.top - live.height / 2
    const small = `translate(${x}px, ${y}px) scale(${scale})`
    const options = { duration: entering ? 440 : 330, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'both' as const }
    const animations = [
      picture.animate({ transform: entering ? [small, 'none'] : [transform, small] }, options),
      pane.animate({ backgroundColor: entering ? ['transparent', '#070e0f'] : [shade, 'transparent'] }, options),
    ]
    animations[0].onfinish = () => {
      if (!entering) dialog.close()
      animations.forEach((animation) => animation.cancel())
    }
  }
  useLayoutEffect(() => {
    if (!open) return
    const dialog = ref.current!
    dialog.showModal()
    // Evita que showModal() deje el foco visible en el botón de cerrar al abrir.
    dialog.focus({ preventScroll: true })
    transition(true)
  }, [open])
  useLayoutEffect(() => {
    if (!open) return
    syncHint()
    const win = ref.current?.ownerDocument.defaultView
    if (!win) return
    win.addEventListener('resize', syncHint)
    return () => win.removeEventListener('resize', syncHint)
  }, [open, syncHint])
  function close() {
    if (closing.current) return
    closing.current = true
    setHiding(true)
    transition(false)
  }
  function handleZoomClick(event: MouseEvent<HTMLButtonElement>) {
    if (closing.current || scroll.current?.getAnimations?.().length) return
    if (event.detail === 0 && event.clientX === 0 && event.clientY === 0) {
      setZoom((current) => !current)
      return
    }
    const visible = visibleImageBox(event.currentTarget, activeImage(scroll.current, trigger.current, index))
    const inside =
      event.clientX >= visible.left &&
      event.clientX <= visible.right &&
      event.clientY >= visible.top &&
      event.clientY <= visible.bottom
    if (inside) setZoom((current) => !current)
    else close()
  }
  useLayoutEffect(() => {
    const pane = scroll.current
    if (!pane || !zoom) return
    pane.scrollLeft = (pane.scrollWidth - pane.clientWidth) / 2
    pane.scrollTop = (pane.scrollHeight - pane.clientHeight) / 2
  }, [zoom])
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.enlarge}
        aria-label={'Ampliar imagen · ' + label}
        onClick={() => setOpen(true)}
      >
        <IconMaximize size={20} />
      </button>
      <dialog
        ref={ref}
        tabIndex={-1}
        aria-label={label}
        className={styles.zoomDialog}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') e.nativeEvent.stopImmediatePropagation()
        }}
        onCancel={(event) => {
          event.preventDefault()
          close()
        }}
        onClose={() => {
          closing.current = false
          setHiding(false)
          setOpen(false)
          setZoom(false)
        }}
      >
        <button
          type="button"
          className={styles.closeZoom}
          aria-label="Cerrar imagen"
          onClick={close}
        >
          <IconX />
        </button>
        {open && (
          <>
            <div ref={scroll} className={styles.zoomScroll}>
              <button
                type="button"
                className={styles.zoomContent}
                aria-label={zoom ? 'Reducir imagen' : 'Acercar imagen'}
                aria-pressed={zoom}
                onClick={handleZoomClick}
              >
                {media.map((entry, i) => {
                  const active = i === index
                  if (!active && !preload.has(i)) return null
                  return (
                    <span key={entry.src} data-slide={i} className={styles.slide} style={{ opacity: active ? 1 : 0 }}>
                      <Image
                        fill
                        loading="eager"
                        fetchPriority={active || near.has(i) ? 'high' : 'low'}
                        src={entry.src}
                        sizes={FRAME_SIZES}
                        alt={active ? label : ''}
                        onLoad={active ? syncHint : undefined}
                        style={{ objectFit: 'contain' }}
                      />
                      {/* La de debajo es la de la ficha, ya en caché: abre al instante, pero aquí se vería estirada. */}
                      {active && (
                        <Image
                          fill
                          loading="eager"
                          src={entry.src}
                          sizes="100vw"
                          quality={90}
                          alt=""
                          style={{ objectFit: 'contain' }}
                        />
                      )}
                      {active && zoom && (
                        <Image
                          fill
                          unoptimized
                          loading="eager"
                          src={sameOriginMedia(entry.src)}
                          alt=""
                          style={{ objectFit: 'contain' }}
                        />
                      )}
                    </span>
                  )
                })}
              </button>
            </div>
            <p
              className={styles.zoomHint}
              data-hidden={zoom || hiding}
              style={hintTop != null ? ({ '--hint-top': `${hintTop}px` } as CSSProperties) : undefined}
            >
              Toca la imagen para ampliar y moverte
              <br />
              Toca fuera para salir
            </p>
          </>
        )}
      </dialog>
    </>
  )
}

export function PlotGallery({
  media,
  theme,
  title,
  preview = false,
}: {
  media: GalleryItem[]
  theme: GroveTheme
  title: string
  preview?: boolean
}) {
  const [local, setLocal] = useState(0)
  const shared = useContext(GalleryContext)
  const selected = shared?.selected ?? local
  const setSelected = shared?.select ?? setLocal
  const [entrance, setEntrance] = useState<'waiting' | 'ready' | 'done'>(
    preview || media[0]?.kind !== 'image' ? 'done' : 'waiting',
  )
  const index = Math.min(selected, Math.max(media.length - 1, 0))
  const item = media[index]
  const cover = useRef<HTMLImageElement>(null)
  const opening = !preview && index === 0 && entrance !== 'done'
  useLayoutEffect(() => {
    if (opening && cover.current) return holdCover(cover.current)
  }, [opening])
  const first = Math.min(
    Math.floor(index / VISIBLE_DESKTOP) * VISIBLE_DESKTOP,
    Math.max(media.length - VISIBLE_DESKTOP, 0),
  )
  const thumbSizes = preview ? '112px' : '(min-width: 701px) 10vw, 30vw'
  // Mantén los mismos nodos decodificados al cambiar de foto y adelanta dos pasos al recorrer la galería.
  const warm = media.length > 1
    ? [
        (index + media.length - 1) % media.length,
        (index + 1) % media.length,
        ...(index > 0 ? [(index + 2) % media.length] : []),
      ]
    : []
  const [decoded, setDecoded] = useState<Set<string>>(() => new Set())
  const change = (step: number) => setSelected((index + step + media.length) % media.length)
  const gestures = useGallerySwipe(media, index, setSelected)
  // En móvil la tira muestra 3 miniaturas en vez de 4, así que con 4 elementos ya necesita scroll horizontal.
  const scrollableThumbs = media.length > VISIBLE_MOBILE
  const thumbScrollMode = media.length > VISIBLE_DESKTOP ? 'true' : scrollableThumbs ? 'compact' : undefined
  const thumbStrip = useThumbStrip(index, media.length, scrollableThumbs)
  const key = (event: KeyboardEvent) => {
    if (media.length < 2 || (event.target as HTMLElement).tagName === 'VIDEO') return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      change(event.key === 'ArrowRight' ? 1 : -1)
    }
  }

  return (
    <section
      className={styles.gallery}
      aria-label="Galería del proyecto"
      // WebKit can restore :focus-visible to the section after a touch closes the dialog.
      onPointerDownCapture={(event) => { event.currentTarget.dataset.pointer = 'true' }}
      onKeyDownCapture={(event) => { delete event.currentTarget.dataset.pointer }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) delete event.currentTarget.dataset.pointer
      }}
      onKeyDown={key}
      tabIndex={media.length > 1 ? 0 : undefined}
    >
      <div className={styles.stage} data-theme={theme} data-project-stage="">
        <div className={styles.screen} data-project-frame="">
          <div
            {...gestures}
            className={styles.surface}
            data-project-surface=""
            data-video={item?.kind === 'video'}
            data-entrance={index === 0 ? entrance : 'done'}
            onAnimationEnd={() => setEntrance('done')}
          >
            {item?.kind === 'image' && index !== 0 && !decoded.has(item.src) && (
              <Image
                src={item.src}
                alt=""
                fill
                sizes={thumbSizes}
                loading="eager"
                className={styles.capture}
              />
            )}
            {media.map((entry, i) => {
              const active = i === index
              if (entry.kind === 'video') {
                if (!active && !warm.includes(i)) return null
                return (
                  <div key={entry.src} data-slide={i} className={styles.slide} inert={!active} style={{ opacity: active ? 1 : 0 }}>
                    <ProjectVideo active={active} src={entry.src} poster={media.find(({ kind }) => kind === 'image')?.src} />
                  </div>
                )
              }
              if (!active && !warm.includes(i) && (i < first || i >= first + VISIBLE_DESKTOP))
                return null
              return (
                <Image
                  key={entry.src}
                  ref={i === 0 ? cover : undefined}
                  src={entry.src}
                  alt={active ? entry.label : ''}
                  aria-hidden={!active}
                  fill
                  sizes={FRAME_SIZES}
                  data-slide={i}
                  data-gallery-frame={active}
                  loading="eager"
                  fetchPriority={active ? 'high' : 'low'}
                  style={{ opacity: active ? 1 : 0, pointerEvents: 'none' }}
                  onLoad={() => {
                    setDecoded((prev) => prev.has(entry.src) ? prev : new Set(prev).add(entry.src))
                    if (i === 0) setEntrance((prev) => prev === 'waiting' && active ? 'ready' : 'done')
                  }}
                  onError={() => { if (i === 0) setEntrance('done') }}
                  className={styles.capture}
                />
              )
            })}
            {item?.kind === 'image' && <ImageZoom media={media} index={index} />}
            {!item && (
              <div className={styles.empty}>
                <IconDeviceDesktop size={34} aria-hidden="true" />
                <span>{title}</span>
              </div>
            )}
          </div>
        </div>
      </div>
      {media.length > 0 && (
        <div className={styles.film} data-project-film="">
          <div className={styles.filmMeta} aria-live="polite">
            <span>{item?.label}</span>
            <span>
              {index + 1} / {media.length}
            </span>
          </div>
          {media.length > 1 && (
            <div className={styles.controls}>
              <button type="button" className={styles.arrow} onClick={() => change(-1)} aria-label="Anterior">
                <IconChevronLeft size={18} />
              </button>
              <div
                {...thumbStrip}
                className={styles.thumbs}
                data-scrollable={thumbScrollMode}
                style={{ '--thumb-count': media.length } as CSSProperties}
              >
                {media.map((entry, i) => (
                  <button
                    type="button"
                    key={entry.src}
                    data-thumb={i}
                    className={styles.thumb}
                    aria-label={entry.label}
                    aria-pressed={i === index}
                    onClick={() => setSelected(i)}
                  >
                    {entry.kind === 'video' ? (
                      <VideoThumbnail src={entry.src} />
                    ) : (
                      <Image
                        src={entry.src}
                        alt=""
                        fill
                        draggable={false}
                        sizes={thumbSizes}
                      />
                    )}
                  </button>
                ))}
              </div>
              <button type="button" className={styles.arrow} onClick={() => change(1)} aria-label="Siguiente">
                <IconChevronRight size={18} />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function PlotPanels({
  gallery,
  summary,
  initialSummary = false,
}: {
  gallery: ReactNode
  summary: ReactNode
  initialSummary?: boolean
}) {
  const mediaPanel = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState<'gallery' | 'summary'>(initialSummary ? 'summary' : 'gallery')
  const [selected, setSelected] = useState(0)
  return (
    <GalleryContext.Provider
      value={{
        selected,
        select: (i) => {
          setSelected(i)
          setPanel('gallery')
        },
      }}
    >
      <div className={styles.panels} data-panel={panel}>
        <div className={styles.switch} role="group" aria-label="Sección del proyecto">
          <button type="button" aria-pressed={panel === 'gallery'} onClick={() => setPanel('gallery')}>
            Galería
          </button>
          <button
            type="button"
            aria-pressed={panel === 'summary'}
            onClick={() => {
              mediaPanel.current?.querySelector('video')?.pause()
              setPanel('summary')
            }}
          >
            Resumen
          </button>
        </div>
        <div ref={mediaPanel} className={styles.mediaPanel}>
          {gallery}
        </div>
        <div className={styles.infoPanel}>{summary}</div>
      </div>
    </GalleryContext.Provider>
  )
}
