'use client'

// The band under the canvas of an animated document: its slides one after the
// other, what moves in each of them and where the film is.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { IconCopy, IconCopyPlus, IconKeyframes, IconMusicOff, IconScissors, IconTrash, IconVolumeOff } from '@tabler/icons-react'
import { SCALE, TRANSITIONS, clockTime, filmLength, getActiveSlide, isSound, markName, onTrack, pickedKey, removePicked, rulerRest, rulerSteps, scenesOf, silence, soundsOn, timeOf, type Picked, type Scene as SceneTimes, type Slide, type SoundKind } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import css from './studio.module.css'
import { BottomBar } from './BottomBar'
import { createGestures } from './gestures'
import { useClockHandle } from './player'
import { SOUND_KINDS, SoundTracks, soundTracks } from './SoundTracks'
import { SIZES, Scene, px, type MenuTarget } from './Tracks'
import { Divider, MenuItem, Popover, Segmented, cx, hiding, usePopover } from './ui'
import { useClips } from './useClips'
import { useStudio } from './useStudio'
import { VideoSettings } from './VideoSettings'

/** Room before the first instant, for the buttons of the tracks. */
const HEAD = 64
const RULER = 32
/** Under the tracks: the bar of slides and the room around it. */
const FOOT = 88

// ─── The ruler ──────────────────────────────────────────────────────────────

/** The ruler is drawn in stretches of this many px, and only those in sight. */
const STRETCH = 500
/** Least room between two marks for there to be a dot halfway. */
const HALVED = 24

/** @param until Where it ends, in ms. */
function Ruler({ scroller, scale, until }: { scroller: RefObject<HTMLDivElement | null>; scale: number; until: number }) {
  const [sight, setSight] = useState({ from: 0, to: 0 })
  // Not any sooner: what it scrolls in is over it, and is told last.
  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const look = () => {
      const from = Math.floor((node.scrollLeft - HEAD) / STRETCH) * STRETCH
      const to = Math.ceil((node.scrollLeft - HEAD + node.clientWidth) / STRETCH) * STRETCH
      setSight((now) => (now.from === from && now.to === to ? now : { from, to }))
    }
    look()
    const observer = new ResizeObserver(look)
    observer.observe(node)
    node.addEventListener('scroll', look, { passive: true })
    return () => {
      observer.disconnect()
      node.removeEventListener('scroll', look)
    }
  }, [scroller, scale])

  const { named, marked } = rulerSteps(scale)
  const apart = px(marked, scale)
  const first = Math.max(0, Math.floor(sight.from / apart))
  const last = Math.min(Math.ceil(until / marked) - 1, Math.ceil(sight.to / apart))
  const marks = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => (first + i) * marked)
  const dot = 'absolute top-[24.5px] size-[2.5px] -ml-[1.25px] rounded-full bg-[var(--ink-3)]'
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 touch-none" style={{ height: RULER }}>
      {marks.map((ms) => (
        <span key={ms} className="absolute top-0" style={{ left: px(ms, scale) }}>
          {ms % named === 0 ? (
            <>
              <span className="absolute top-0.5 -translate-x-1/2 text-[12.5px] leading-5 tabular-nums text-[var(--ink-3)]">{markName(ms)}</span>
              <span className={dot} />
            </>
          ) : (
            <span className="absolute top-[19px] h-2 w-[1.5px] -ml-[0.75px] rounded-sm bg-[var(--ink-3)]" />
          )}
          {apart >= HALVED && <span className={dot} style={{ left: apart / 2 }} />}
        </span>
      ))}
    </div>
  )
}

/** Between two slides: how one gives way to the other. */
function Joint({ slide, end, scale }: { slide: Slide; end: number; scale: number }) {
  const { picks, seek, setTab } = useStudio()
  const { transition, duration } = slide.animation
  const short = TRANSITIONS.find(({ id }) => id === transition?.id)?.short
  const picked = { slideId: slide.id, kind: 'transition' } as const
  const on = picks.some((other) => pickedKey(other) === pickedKey(picked))
  const name = short ? `Transición: ${short}` : 'Elegir una transición'
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={on}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        seek({ slideId: slide.id, at: duration - (transition ? transition.duration / 2 : 1) })
        setTab('slide', 'animate')
      }}
      className={cx('absolute top-1.5 z-10 h-7 min-w-7 -translate-x-1/2 flex items-center justify-center gap-[5px] rounded-full bg-[#0e0e0e] text-[12.5px] transition-[background-color,opacity] hover:bg-[#222]', short ? 'px-[9px]' : !on && css.offered, on && 'shadow-[inset_0_0_0_1.5px_#f0f0f0]')}
      style={{ left: px(end, scale) }}
    >
      <IconKeyframes size={14} />
      {short}
    </button>
  )
}

/** Where the film is and, in red, what the pointer looks at. They move with the clock and not with React, that has enough with the canvas. */
function Needles({ scenes, scale }: { scenes: SceneTimes[]; scale: number }) {
  const clock = useClockHandle()
  const playhead = useRef<HTMLDivElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const draw = () => {
      const { moment, peek } = clock.get()
      const at = timeOf(scenes, moment)
      if (playhead.current) playhead.current.style.transform = `translateX(${px(at, scale)}px)`
      if (time.current) time.current.textContent = clockTime(at)
      if (!ghost.current) return
      ghost.current.style.opacity = peek ? '0.5' : '0'
      if (peek) ghost.current.style.transform = `translateX(${px(timeOf(scenes, peek), scale)}px)`
    }
    draw()
    return clock.subscribe(draw)
  }, [clock, scenes, scale])
  return (
    <>
      <div ref={ghost} aria-hidden className="absolute top-1.5 bottom-0 left-0 z-20 w-[1.5px] bg-[#ff342a] pointer-events-none" />
      <div ref={playhead} aria-hidden className="absolute top-1.5 bottom-0 left-0 z-20 w-[1.5px] pointer-events-none">
        <span className={css.head}>
          <span ref={time} />
        </span>
        <span className="absolute inset-x-0 top-[26px] bottom-0 bg-[#f0f0f0] opacity-80" />
      </div>
    </>
  )
}

// ─── Menus ──────────────────────────────────────────────────────────────────

/** What can be done to a block, or to what a device shows. */
function BlockMenu({ target, open, anchor, onClose }: { target: MenuTarget | null; open: boolean; anchor: RefObject<HTMLElement | null>; onClose: () => void }) {
  const { doc, clearScreenshot } = useStudio()
  const { hidden, pack, duplicate, toggle, remove } = useClips()
  const act = (action: () => void) => () => {
    onClose()
    action()
  }
  const copy = async () => {
    const text = pack()
    if (!text) return false
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      toast.error('El navegador no deja usar el portapapeles.')
      return false
    }
  }
  const media = target !== null && 'slot' in target ? target : null
  const block = target !== null && 'id' in target
  const video = media && doc.slides.find(({ id }) => id === media.slideId)?.media[media.slot].video
  const name = video ? 'Vídeo' : 'Imagen'
  const { label: putAway, icon: PutAway } = hiding(hidden, target !== null && 'kind' in target && isSound(target))
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} at={target && (media ? `${media.slideId}/${media.slot}` : pickedKey(target as Exclude<MenuTarget, { slot: number }>))} side="top" width={video ? 236 : 174} title={media ? name : 'Bloque'} bare>
      <div className="p-1.5">
        {media && <h2 className="px-3 pt-1.5 pb-2 text-[13px] text-[var(--ink-2)]">{name}</h2>}
        {media && video && (
          <div className="px-1 pb-1.5">
            <VideoSettings raised {...media} />
          </div>
        )}
        {block && (
          <>
            <MenuItem onClick={act(() => void copy().then((done) => done && remove()))}>
              <IconScissors size={16} /> Cortar
            </MenuItem>
            <MenuItem onClick={act(() => void copy())}>
              <IconCopy size={16} /> Copiar
            </MenuItem>
            <MenuItem onClick={act(duplicate)}>
              <IconCopyPlus size={16} /> Duplicar
            </MenuItem>
            <MenuItem onClick={act(toggle)}>
              <PutAway size={16} /> {putAway}
            </MenuItem>
          </>
        )}
        <MenuItem danger onClick={act(media ? () => clearScreenshot(media.slot) : remove)}>
          <IconTrash size={16} /> Eliminar
        </MenuItem>
      </div>
    </Popover>
  )
}

/** A track as a whole: what can be done to it, and to all the blocks it has. */
function TrackButton({ name, icon, blocks, children }: { name: string; icon: ReactNode; blocks: Picked[]; children: ReactNode }) {
  const { changeDoc } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  return (
    <>
      <button ref={ref} type="button" title={name} aria-label={name} aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className={cx('size-9 grid place-items-center rounded-full transition-colors hover:bg-[#222]', open && 'bg-[#222]')}>
        {icon}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={236} title={name} bare>
        <div className="p-2 grid gap-2">
          <h2 className="px-1.5 pt-1 text-[14px]">{name}</h2>
          {children}
          <Divider />
          <MenuItem
            danger
            disabled={blocks.length === 0}
            onClick={() => {
              close()
              changeDoc((d) => removePicked(d, blocks))
            }}
          >
            <IconTrash size={16} /> {blocks.length === 0 ? 'No hay bloques' : blocks.length === 1 ? 'Eliminar 1 bloque' : `Eliminar ${blocks.length} bloques`}
          </MenuItem>
        </div>
      </Popover>
    </>
  )
}

/** The one of a kind of block, in this slide or in all of them. */
function SlideTrackButton({ kind, name, icon }: { kind: 'text' | 'move'; name: string; icon: ReactNode }) {
  const { doc } = useStudio()
  const [everywhere, setEverywhere] = useState(false)
  const active = getActiveSlide(doc)
  return (
    <TrackButton name={name} icon={icon} blocks={(everywhere ? doc.slides : [active]).flatMap((slide) => onTrack(slide, kind))}>
      <Segmented
        raised
        label="De qué diapositivas"
        options={[
          { id: 'this', label: `Diapositiva ${doc.slides.indexOf(active) + 1}` },
          { id: 'all', label: 'Todas' },
        ]}
        value={everywhere ? 'all' : 'this'}
        onChange={(id) => setEverywhere(id === 'all')}
      />
    </TrackButton>
  )
}

/** The one of a kind of sound, that can be left in silence. */
function SoundTrackButton({ kind }: { kind: SoundKind }) {
  const { doc, changeDoc } = useStudio()
  const silent = doc.silent.includes(kind)
  const { name, icon } = SOUND_KINDS[kind]
  const { label, icon: PutAway } = hiding(silent, true)
  const Icon = !silent ? icon : kind === 'music' ? IconMusicOff : IconVolumeOff
  return (
    <TrackButton name={`Pista de ${name.toLowerCase()}`} icon={<Icon size={19} className={silent ? 'text-[var(--ink-3)]' : 'text-[var(--sound)]'} />} blocks={soundsOn(doc, kind).map(({ id }) => ({ kind, id }))}>
      <MenuItem onClick={() => changeDoc((d) => silence(d, kind, !silent))}>
        <PutAway size={16} /> {label} la pista
      </MenuItem>
    </TrackButton>
  )
}

function Rail({ sounds }: { /** Those of which there is something. */ sounds: SoundKind[] }) {
  return (
    <div className="absolute left-[14px] top-1/2 z-20 -translate-y-1/2 p-0.5 grid gap-0 rounded-full bg-[#0e0e0e] [&>button]:my-0">
      <SlideTrackButton kind="text" name="Pista de texto" icon={<span className="text-[15px] font-normal text-[var(--text)]">Aa</span>} />
      <SlideTrackButton kind="move" name="Pista de animación" icon={<IconKeyframes size={19} className="text-[var(--mockup)]" />} />
      {sounds.map((kind) => (
        <SoundTrackButton key={kind} kind={kind} />
      ))}
    </div>
  )
}

// ─── The band ───────────────────────────────────────────────────────────────

/** How far along the band the playhead gets by itself, before the band goes with it; and how close to its end, by hand. */
const AHEAD = 0.75
const MARGIN = 40
/** Ms the band stays where the wheel left it, however far the film goes. */
const WHEEL_REST = 2_500

/** Moves the band: with the wheel, after the film, and around what is looked at when it is seen closer. */
function useScroll(scenes: SceneTimes[], scale: number) {
  const { setTimeline } = useStudio()
  const clock = useClockHandle()
  const scroller = useRef<HTMLDivElement>(null)
  /** Place on screen that stays put when the scale changes; by default, that of the playhead. */
  const aim = useRef<number | null>(null)
  const drawn = useRef({ left: 0, scale })
  const wheeled = useRef(-WHEEL_REST)

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    const { left, scale: before } = drawn.current
    if (before !== scale) {
      const playhead = HEAD + px(timeOf(scenes, clock.get().moment), before) - left
      const x = aim.current ?? (playhead >= 0 && playhead <= node.clientWidth ? playhead : node.clientWidth / 2)
      node.scrollLeft = ((left + x - HEAD) / before) * scale + HEAD - x
      aim.current = null
    }
    drawn.current = { left: node.scrollLeft, scale }
  }, [clock, scenes, scale])

  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const onScroll = () => {
      drawn.current.left = node.scrollLeft
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      wheeled.current = performance.now()
      if (!e.ctrlKey && !e.metaKey) {
        node.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
        return
      }
      aim.current = e.clientX - node.getBoundingClientRect().left
      setTimeline({ scale: Math.min(SCALE.max, Math.max(SCALE.min, scale * Math.exp(-e.deltaY * 0.002))) })
    }
    node.addEventListener('scroll', onScroll, { passive: true })
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      node.removeEventListener('scroll', onScroll)
      node.removeEventListener('wheel', onWheel)
    }
  }, [scale, setTimeline])

  useEffect(() => {
    let { moment } = clock.get()
    return clock.subscribe(() => {
      const { moment: next, playing } = clock.get()
      const node = scroller.current
      if (next === moment || !node) return
      moment = next
      if (playing && performance.now() - wheeled.current < WHEEL_REST) return
      const x = HEAD + px(timeOf(scenes, next), scale) - node.scrollLeft
      const last = playing ? node.clientWidth * AHEAD : node.clientWidth - MARGIN
      if (x < HEAD) node.scrollLeft += x - HEAD
      else if (x > last) node.scrollLeft += x - last
    })
  }, [clock, scenes, scale])

  return scroller
}

export function Timeline({ onAdd }: { onAdd: () => void }) {
  const studio = useStudio()
  const { doc, picks, timeline, selectedTextId, tab, mode, track, activeSlot } = studio
  const { scale, compact, careful } = timeline
  const clock = useClockHandle()
  const scenes = useMemo(() => scenesOf(doc), [doc])
  const total = filmLength(doc)
  const rest = rulerRest(scale)
  const scroller = useScroll(scenes, scale)
  const strip = useRef<HTMLDivElement>(null)
  const [hands] = useState(createGestures)

  const [unfolded, setUnfolded] = useState<string[]>([])
  const unfold = useCallback((slideId: string) => setUnfolded((ids) => (ids.includes(slideId) ? ids.filter((id) => id !== slideId) : [...ids, slideId])), [])
  /** The one menu there is; it keeps what it was about while it fades out. */
  const [menu, setMenu] = useState<{ target: MenuTarget | null; open: boolean }>({ target: null, open: false })
  const menuAnchor = useRef<HTMLElement | null>(null)
  const closeMenu = useCallback(() => setMenu((now) => ({ ...now, open: false })), [])
  const openMenu = useCallback((anchor: HTMLElement, target: MenuTarget) => {
    menuAnchor.current = anchor
    setMenu({ target, open: true })
  }, [])

  // What the pointer does comes after what is on screen.
  useLayoutEffect(() => {
    if (strip.current) hands.show({ studio, clock, scenes, scale, strip: strip.current, openMenu, unfold })
  })

  const sizes = SIZES[compact ? 'compact' : 'normal']
  /** Rows that the slide with the most devices in sight takes. */
  const rows = Math.max(1, ...doc.slides.map(({ id, state }) => (unfolded.includes(id) ? state.count : 1)))
  const seen = RULER + sizes.track.text + sizes.track.move + rows * sizes.track.media
  const tracks = useMemo(() => soundTracks(doc, tab === 'sound' ? track : null), [doc, tab, track])
  const height = seen + tracks.length * sizes.track.sound + FOOT
  const turn = tab === 'text' ? 'text' : tab === 'mockup' && mode === 'animate' ? 'move' : null
  const held = tab === 'mockup' && picks.length === 0 ? activeSlot : null
  return (
    <section aria-label="Línea de tiempo" className={cx(css.panel, css.edge, css.timeline)} style={{ height }}>
      <div ref={scroller} className={cx(css.row, 'absolute inset-0 overflow-x-auto overflow-y-hidden rounded-[inherit]')}>
        <div
          className="relative h-full min-w-full [touch-action:pan-x]"
          style={{ width: HEAD + px(total + rest, scale) }}
          onPointerDown={hands.scrub}
          onPointerMove={(e) => {
            // Words being written are not to be taken out of sight.
            if (e.pointerType === 'mouse' && e.buttons === 0) hands.peek(selectedTextId === null ? e.clientX : null)
          }}
          onPointerLeave={() => hands.peek(null)}
        >
          <div ref={strip} className="absolute inset-y-0" style={{ left: HEAD, width: px(total, scale) }}>
            {scenes.map(({ slide, start }) => (
              <Scene
                key={slide.id}
                left={px(start, scale)}
                last={slide === doc.slides[doc.slides.length - 1]}
                ruler={RULER}
                slide={slide}
                scale={scale}
                sizes={sizes}
                active={slide.id === doc.activeId}
                turn={slide.id === doc.activeId ? turn : null}
                held={slide.id === doc.activeId ? held : null}
                unfolded={unfolded.includes(slide.id)}
                chosen={picks.filter(({ slideId }) => slideId === slide.id).map(pickedKey).join(' ')}
                careful={careful}
                gestures={hands.gestures}
              />
            ))}
            <SoundTracks doc={doc} tracks={tracks} top={seen} scale={scale} sizes={sizes} chosen={picks.filter(isSound).map(pickedKey).join(' ')} careful={careful} gestures={hands.gestures} />
            <Ruler scroller={scroller} scale={scale} until={total + rest} />
            <div aria-hidden className="absolute inset-y-0 left-full bg-[#0e0e0e]/50 pointer-events-none" style={{ width: px(rest, scale) }} />
            {scenes.slice(0, -1).map(({ slide, end }) => (
              <Joint key={slide.id} slide={slide} end={end} scale={scale} />
            ))}
            <Needles scenes={scenes} scale={scale} />
          </div>
        </div>
      </div>
      <Rail sounds={tracks.filter(({ clips }) => clips.length > 0).map(({ kind }) => kind)} />
      <div className="absolute inset-x-3 bottom-3 z-20 flex justify-center pointer-events-none [&>*]:pointer-events-auto">
        <BottomBar onAdd={onAdd} />
      </div>
      <BlockMenu {...menu} anchor={menuAnchor} onClose={closeMenu} />
    </section>
  )
}
