import { useLayoutEffect, useRef, type TouchEvent as ReactTouchEvent } from 'react'
import type { GalleryItem } from '@/lib/public-project'

export function neighbor(media: GalleryItem[], index: number, direction: number, photosOnly: boolean) {
  for (let step = 1; step < media.length; step++) {
    const next = (index + step * direction + media.length) % media.length
    if (!photosOnly || media[next].kind === 'image') return next
  }
  return index
}

type Drag = {
  x: number
  y: number
  frame: HTMLElement
  fullscreen: boolean
  width: number
  offset: number
  next: number
  outgoing: HTMLElement
  incoming?: HTMLElement
  reduced: boolean
}

function clear(drag: Drag) {
  for (const layer of [drag.outgoing, drag.incoming]) {
    if (!layer) continue
    layer.style.removeProperty('transform')
    layer.removeAttribute('data-dragging')
  }
}

function position(drag: Drag, dx: number, next: number, side = Math.sign(dx)) {
  if (drag.next !== next) {
    clear(drag)
    drag.next = next
    drag.incoming = drag.frame.querySelector<HTMLElement>(`[data-slide="${next}"]`) ?? undefined
  }
  if (!drag.incoming || drag.reduced || !drag.width) return
  drag.offset = Math.max(-drag.width, Math.min(dx, drag.width))
  drag.outgoing.style.transform = `translateX(${drag.offset}px)`
  drag.incoming.style.transform = `translateX(${drag.offset - side * drag.width}px)`
  drag.incoming.setAttribute('data-dragging', '')
}

export function useGallerySwipe(media: GalleryItem[], index: number, select: (next: number) => void) {
  const surface = useRef<HTMLDivElement>(null)
  const swipe = useRef<Drag | null>(null)
  const suppressTap = useRef(false)
  const animations = useRef<Animation[]>([])

  function stopMotion() {
    animations.current.forEach(animation => animation.cancel())
    animations.current = []
    if (swipe.current) clear(swipe.current)
    swipe.current = null
  }

  useLayoutEffect(() => {
    const node = surface.current!
    const move = (event: TouchEvent) => {
      const drag = swipe.current
      if (!drag || event.touches.length !== 1) return
      const touch = event.touches[0]
      const dx = touch.clientX - drag.x
      const dy = touch.clientY - drag.y
      if (!drag.incoming && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.4)) return
      if (event.cancelable) event.preventDefault()
      suppressTap.current = true
      if (dx === 0) {
        clear(drag)
        drag.offset = 0
        drag.incoming = undefined
        drag.next = index
        return
      }
      position(drag, dx, neighbor(media, index, dx < 0 ? 1 : -1, drag.fullscreen))
    }
    node.addEventListener('touchmove', move, { passive: false })
    return () => {
      node.removeEventListener('touchmove', move)
      if (swipe.current) clear(swipe.current)
      swipe.current = null
    }
  }, [media, index])

  function start(event: ReactTouchEvent) {
    stopMotion()
    suppressTap.current = false
    if (media.length < 2 || event.touches.length !== 1) return
    const target = event.target as HTMLElement
    const fullscreen = !!target.closest('dialog')
    const frame = fullscreen ? target.closest<HTMLElement>('[aria-pressed="false"]') : surface.current
    if (!frame) return
    const outgoing = frame.querySelector<HTMLElement>(`[data-slide="${index}"]`)
    if (!outgoing) return
    const touch = event.touches[0]
    swipe.current = {
      x: touch.clientX, y: touch.clientY, frame, fullscreen, outgoing,
      width: frame.getBoundingClientRect().width, offset: 0, next: index,
      reduced: !!frame.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    }
  }

  function finish(event?: ReactTouchEvent) {
    const drag = swipe.current
    swipe.current = null
    if (!drag) return
    const touch = event && !event.touches.length && event.changedTouches[0]
    const dx = touch ? touch.clientX - drag.x : 0
    const dy = touch ? touch.clientY - drag.y : 0
    const commit = Math.abs(dx) >= 36 && Math.abs(dx) >= Math.abs(dy) * 1.4
    if (commit) {
      suppressTap.current = true
      const next = neighbor(media, index, dx < 0 ? 1 : -1, drag.fullscreen)
      // A quick flick may end before the browser delivers a touchmove.
      if (next !== drag.next || Math.sign(dx) !== Math.sign(drag.offset)) position(drag, 0, next, Math.sign(dx))
    }
    clear(drag)
    if (!drag.incoming || drag.next === index) return
    if (!drag.reduced && drag.width && typeof drag.outgoing.animate === 'function') {
      const side = Math.sign(commit ? dx : drag.offset)
      const end = commit ? side * drag.width : 0
      const options = { duration: commit ? 300 : 210, easing: 'cubic-bezier(.22,.75,.25,1)' }
      // The selected item changes immediately. Keep both decoded layers visible until they settle.
      animations.current = [drag.outgoing, drag.incoming].map((layer, i) =>
        layer.animate([drag.offset, end].map(x => ({
          transform: `translateX(${x - i * side * drag.width}px)`, opacity: 1,
        })), options),
      )
    }
    if (commit) select(drag.next)
  }

  return {
    ref: surface,
    onPointerDown: () => { suppressTap.current = false },
    onTouchStart: start,
    onTouchCancel: () => finish(),
    onTouchEnd: finish,
    onClickCapture(event: React.MouseEvent) {
      if (suppressTap.current && event.detail > 0) {
        event.stopPropagation()
        event.preventDefault()
      }
      suppressTap.current = false
    },
  }
}
