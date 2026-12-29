'use client'

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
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
import { holdCover } from './camera'
import styles from './project-sheet.module.css'

const VISIBLE = 4
const FRAME_SIZES = '(min-width: 701px) and (min-height: 591px) 55vw, 90vw'
const GalleryContext = createContext<{ selected: number; select: (i: number) => void } | null>(null)
export const useGallery = () => useContext(GalleryContext)!

function useOpeningFrame() {
  const ref = useRef<HTMLVideoElement>(null)
  const started = useRef(false)
  useLayoutEffect(() => {
    const video = ref.current!
    const showFrame = () => {
      if (!started.current && video.paused && video.duration > 0) {
        video.currentTime = Math.min(0.1, video.duration / 3)
      }
    }
    if (video.readyState >= 1) showFrame()
    else video.addEventListener('loadedmetadata', showFrame, { once: true })
    return () => video.removeEventListener('loadedmetadata', showFrame)
  }, [])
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

function ProjectVideo({ src, poster }: { src: string; poster?: string }) {
  const { ref, start } = useOpeningFrame()
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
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
        poster={ready ? undefined : poster}
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        preload="metadata"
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

function ImageZoom({ src, label }: { src: string; label: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const closing = useRef(false)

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
    transition(true)
  }, [open])
  function close() {
    if (closing.current) return
    closing.current = true
    transition(false)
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
        aria-label={label}
        className={styles.zoomDialog}
        onKeyDown={(e) => e.stopPropagation()}
        onCancel={(event) => {
          event.preventDefault()
          close()
        }}
        onClose={() => {
          closing.current = false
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
          <div ref={scroll} className={styles.zoomScroll}>
            <button
              type="button"
              className={styles.zoomContent}
              aria-label={zoom ? 'Reducir imagen' : 'Acercar imagen'}
              aria-pressed={zoom}
              onClick={() => {
                if (!closing.current && !scroll.current?.getAnimations?.().length) setZoom(!zoom)
              }}
            >
              <Image key={src} fill loading="eager" src={src} sizes={FRAME_SIZES} alt={label} style={{ objectFit: 'contain' }} />
              <Image key={'original-' + src} fill unoptimized loading="eager" src={src} alt="" style={{ objectFit: 'contain' }} />
            </button>
          </div>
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
  const first = Math.min(Math.floor(index / VISIBLE) * VISIBLE, Math.max(media.length - VISIBLE, 0))
  const thumbSizes = preview ? '112px' : '(min-width: 701px) 10vw, 20vw'
  // Mantén los mismos nodos decodificados al cambiar de foto, incluso al pasar de bloque.
  const warm = media.length > 1 ? [(index + media.length - 1) % media.length, (index + 1) % media.length] : []
  const [decoded, setDecoded] = useState<Set<string>>(() => new Set())
  const change = (step: number) => setSelected((index + step + media.length) % media.length)
  const swipe = useRef<{ x: number; y: number; fullscreen: boolean } | null>(null)
  const suppressTap = useRef(false)
  const slide = useRef<{ direction: number; fullscreen: boolean } | null>(null)
  const surface = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = surface.current!
    // Cancel only horizontal drags so browser inertia doesn't swallow the next tap.
    const move = (event: TouchEvent) => {
      const start = swipe.current
      if (!start || !event.cancelable || event.touches.length !== 1) return
      const touch = event.touches[0]
      const dx = Math.abs(touch.clientX - start.x)
      if (dx > 8 && dx > Math.abs(touch.clientY - start.y) * 1.4) event.preventDefault()
    }
    node.addEventListener('touchmove', move, { passive: false })
    return () => node.removeEventListener('touchmove', move)
  }, [])
  useLayoutEffect(() => {
    const motion = slide.current
    slide.current = null
    if (!motion) return
    const target = surface.current?.querySelector<HTMLElement>(
      motion.fullscreen ? 'dialog[open] [aria-pressed="false"]' : '[data-gallery-frame="true"]',
    )
    if (!target?.animate || target.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    target.animate([{ transform: `translateX(${motion.direction * 8}%)`, opacity: 0.6 }, { transform: 'none', opacity: 1 }],
      { duration: 180, easing: 'ease-out' })
  }, [index])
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
      onKeyDown={key}
      tabIndex={media.length > 1 ? 0 : undefined}
    >
      <div className={styles.stage} data-theme={theme} data-project-stage="">
        <div className={styles.screen} data-project-frame="">
          <div
            ref={surface}
            className={styles.surface}
            onPointerDown={() => { suppressTap.current = false }}
            onTouchStart={(event) => {
              suppressTap.current = false
              swipe.current = null
              if (media.length < 2 || event.touches.length !== 1) return
              const target = event.target as HTMLElement
              const fullscreen = !!target.closest('dialog')
              if (fullscreen && !target.closest('[aria-pressed="false"]')) return
              const touch = event.touches[0]
              swipe.current = { x: touch.clientX, y: touch.clientY, fullscreen }
            }}
            onTouchCancel={() => { swipe.current = null }}
            onTouchEnd={(event) => {
              const start = swipe.current
              swipe.current = null
              if (!start || event.touches.length || !event.changedTouches.length) return
              const touch = event.changedTouches[0]
              const dx = touch.clientX - start.x
              if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(touch.clientY - start.y) * 1.4) return
              suppressTap.current = true
              const direction = dx < 0 ? 1 : -1
              for (let step = 1; step < media.length; step++) {
                const next = (index + step * direction + media.length) % media.length
                if (start.fullscreen && media[next].kind !== 'image') continue
                slide.current = { direction, fullscreen: start.fullscreen }
                setSelected(next)
                break
              }
            }}
            onClickCapture={(event) => {
              if (suppressTap.current && event.detail > 0) {
                event.stopPropagation()
                event.preventDefault()
              }
              suppressTap.current = false
            }}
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
              if (entry.kind !== 'image' || (!active && !warm.includes(i) && (i < first || i >= first + VISIBLE)))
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
            {item?.kind === 'image' && <ImageZoom src={item.src} label={item.label} />}
            {item?.kind === 'video' && (
              <ProjectVideo
                key={item.src}
                src={item.src}
                poster={media.find(({ kind }) => kind === 'image')?.src}
              />
            )}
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
                className={styles.thumbs}
                style={{ gridTemplateColumns: `repeat(${Math.min(media.length, VISIBLE)},minmax(0,1fr))` }}
              >
                {media.slice(first, first + VISIBLE).map((entry, offset) => (
                  <button
                    type="button"
                    key={entry.src}
                    className={styles.thumb}
                    aria-label={entry.label}
                    aria-pressed={first + offset === index}
                    onClick={() => setSelected(first + offset)}
                  >
                    {entry.kind === 'video' ? (
                      <VideoThumbnail src={entry.src} />
                    ) : (
                      <Image
                        src={entry.src}
                        alt=""
                        fill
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
