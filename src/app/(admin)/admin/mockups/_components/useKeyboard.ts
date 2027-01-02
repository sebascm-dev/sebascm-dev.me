'use client'

// What the keyboard and the clipboard do — the same list the ⌘ button shows.

import { useEffect, useRef } from 'react'
import { cutAfter, cutBefore, duplicateSlide, momentAt, scenesOf, timeOf, type StudioDoc } from '@/lib/mockup'
import { isPictureFile, isSoundFile, isVideoFile } from './media'
import { useClockHandle } from './player'
import { useTogglePlay } from './Transport'
import { useClips } from './useClips'
import { useStudio } from './useStudio'

/** True when any top-layer modal dialog (confirm, command menu, mobile sheet) is open. */
const hasOpenDialog = () => typeof document !== 'undefined' && document.querySelector('dialog[open]') !== null

/** True when the event comes from a field that should keep its own keys. */
function isTyping(event: Event): boolean {
  const target = event.target as HTMLElement | null
  if (!target) return false
  if (target instanceof HTMLInputElement) return target.type !== 'range' && target.type !== 'file'
  return target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName)
}

const step = (doc: StudioDoc, by: number) => doc.slides[doc.slides.findIndex((s) => s.id === doc.activeId) + by]?.id

/** Ms that an arrow takes the film, and those Space has to be held for it to go faster. */
const NUDGE = 100
const HOLD = 250
const FAST = 2

type Options = {
  /** A dialog is open, and keeps the keyboard for itself. */
  asleep: boolean
  presenting: boolean
  setPresenting: (on: boolean) => void
  addSlide: () => void
  /** Makes the film into a file, as the last one. */
  exportFilm: () => void
  toggleFocus: () => void
}

export function useKeyboard({ asleep, presenting, setPresenting, addSlide, exportFilm, toggleFocus }: Options) {
  const studio = useStudio()
  const clips = useClips()
  const clock = useClockHandle()
  const togglePlay = useTogglePlay()
  /** Whether the focus is being moved with the keyboard rather than with clicks. */
  const tabbing = useRef(false)
  /** While Space is down: what will make it go faster, and how the film was. */
  const space = useRef<{ timer: number; fast: boolean; playing: boolean } | null>(null)

  useEffect(() => {
    const onPointerDown = () => {
      tabbing.current = false
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  useEffect(() => {
    /** Enter and Space press a button reached with the keyboard; one left focused by a click, they do not. */
    const isPressing = ({ target }: Event) => tabbing.current && target instanceof Element && target.closest('button, a, [role="button"]') !== null

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbing.current = true
      if (asleep || hasOpenDialog() || isTyping(event)) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const { doc, picks } = studio
      const combo = `${mod ? 'mod+' : ''}${event.shiftKey ? 'shift+' : ''}${key}`
      const go = (by: number) => {
        const id = step(doc, by)
        if (id) studio.goToSlide(id)
      }
      const onSlider = event.target instanceof HTMLInputElement
      const pressing = isPressing(event)

      if (doc.animated && key === ' ' && !mod && !pressing) {
        event.preventDefault()
        if (space.current) return
        const { playing } = clock.get()
        const held = { timer: 0, fast: false, playing }
        held.timer = window.setTimeout(() => {
          held.fast = true
          if (!playing) togglePlay()
          clock.play(FAST)
        }, HOLD)
        space.current = held
        return
      }

      const scenes = scenesOf(doc)
      const jump = (to: (time: number) => number) => () => studio.seek(momentAt(scenes, to(timeOf(scenes, clock.get().moment))))
      // On a slider the arrows move the slider.
      const arrows: Record<string, () => void> = onSlider
        ? {}
        : doc.animated
          ? {
              arrowleft: jump((time) => time - NUDGE),
              arrowright: jump((time) => time + NUDGE),
              'mod+arrowleft': jump((time) => cutBefore(scenes, time)),
              'mod+arrowright': jump((time) => cutAfter(scenes, time)),
            }
          : { arrowleft: () => go(-1), arrowright: () => go(1) }

      const actions: Record<string, () => void> = presenting
        ? { ...arrows, escape: () => setPresenting(false), f: () => setPresenting(false), 'mod+p': () => setPresenting(false) }
        : {
            ...arrows,
            'mod+z': studio.undo,
            'mod+shift+z': studio.redo,
            'mod+y': studio.redo,
            'mod+e': doc.animated ? exportFilm : () => void studio.download(),
            'mod+shift+c': () => void studio.copy(),
            'mod+d': () => (picks.some((picked) => 'id' in picked) ? clips.duplicate() : studio.changeDoc((d) => duplicateSlide(d, d.activeId))),
            'mod+\\': toggleFocus,
            n: addSlide,
            s: () => studio.setTab('slide'),
            m: () => studio.setTab('mockup'),
            t: () => studio.setTab('text'),
            ...(doc.animated && { a: () => studio.setTab('sound') }),
            z: () => studio.setDragMode(studio.dragMode === 'zoom' ? 'tilt' : 'zoom'),
            f: () => setPresenting(true),
            'mod+p': () => setPresenting(true),
            ...(pressing || studio.tab !== 'mockup' ? null : { enter: studio.tidy }),
            ...(picks.length === 0 ? null : { delete: clips.remove, backspace: clips.remove, escape: studio.release }),
          }
      const action = event.altKey ? undefined : actions[combo]
      if (!action) return
      event.preventDefault()
      action()
    }

    /** Space let go: a tap plays the film or stops it, and holding it was only for a while. */
    const onKeyUp = (event: KeyboardEvent) => {
      const held = space.current
      if (event.key !== ' ' || !held) return
      event.preventDefault()
      letGo()
      if (!held.fast) togglePlay()
    }
    const letGo = () => {
      const held = space.current
      if (!held) return
      space.current = null
      clearTimeout(held.timer)
      if (!held.fast) return
      if (held.playing) clock.play()
      else studio.pause()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', letGo)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', letGo)
    }
  }, [studio, clips, clock, togglePlay, asleep, presenting, setPresenting, addSlide, exportFilm, toggleFocus])

  useEffect(() => {
    const onCopy = (event: ClipboardEvent) => {
      const text = asleep || hasOpenDialog() || isTyping(event) ? null : clips.pack()
      if (!text) return
      event.clipboardData?.setData('text/plain', text)
      event.preventDefault()
      if (event.type === 'cut') clips.remove()
    }
    const onPaste = (event: ClipboardEvent) => {
      if (asleep || hasOpenDialog()) return
      // Pasting straight from the clipboard is how a screenshot usually arrives.
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => isPictureFile(file) || isVideoFile(file) || isSoundFile(file))
      if (files.length > 0) void studio.loadFiles(files)
      else if (!studio.doc.animated || isTyping(event) || !clips.paste(event.clipboardData?.getData('text/plain') ?? '')) return
      event.preventDefault()
    }
    window.addEventListener('copy', onCopy)
    window.addEventListener('cut', onCopy)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('copy', onCopy)
      window.removeEventListener('cut', onCopy)
      window.removeEventListener('paste', onPaste)
    }
  }, [studio, clips, asleep])
}
