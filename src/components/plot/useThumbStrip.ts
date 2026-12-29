import { useLayoutEffect, useRef, type DragEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'

const DRAG_THRESHOLD = 5
const MIN_VELOCITY = 0.14
const STOP_VELOCITY = 0.03
const FRICTION = 0.92

type PointerDrag = {
  pointerId: number
  startX: number
  startScroll: number
  lastX: number
  lastTime: number
  velocity: number
  moved: boolean
}

export function useThumbStrip(index: number, count: number, scrollable: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const suppressClick = useRef(false)
  const mounted = useRef(false)
  const inertia = useRef(0)
  const resetTimer = useRef<number | null>(null)
  const cleanupDrag = useRef<(() => void) | null>(null)

  function stopInertia() {
    if (!inertia.current) return
    cancelAnimationFrame(inertia.current)
    inertia.current = 0
  }

  // Rueda vertical sobre la tira -> desplazamiento horizontal suave sin bloquear el scroll general si no rebosa.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !scrollable) return
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || event.deltaY === 0) return
      stopInertia()
      const prev = el.scrollLeft
      el.scrollLeft += event.deltaY
      if (el.scrollLeft !== prev) event.preventDefault()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [scrollable])

  // Limpia cualquier arrastre o inercia en curso al desmontar.
  useLayoutEffect(() => {
    return () => {
      cleanupDrag.current?.()
      stopInertia()
      if (resetTimer.current != null) window.clearTimeout(resetTimer.current)
    }
  }, [])

  // Mantiene la miniatura activa visible cuando el índice cambia por flechas, teclado o deslizamiento de foto.
  useLayoutEffect(() => {
    const el = ref.current
    const firstRender = !mounted.current
    mounted.current = true
    if (!el || !scrollable || el.scrollWidth <= el.clientWidth + 1) return
    const button = el.querySelector<HTMLElement>(`[data-thumb="${index}"]`)
    if (!button) return
    const pad = Math.min(28, el.clientWidth * 0.08)
    const left = button.offsetLeft
    const right = left + button.offsetWidth
    let target: number | null = null
    if (left < el.scrollLeft + pad) {
      target = Math.max(0, left - pad)
    } else if (right > el.scrollLeft + el.clientWidth - pad) {
      target = Math.min(el.scrollWidth - el.clientWidth, right - el.clientWidth + pad)
    }
    if (target == null || Math.abs(target - el.scrollLeft) < 1) return
    stopInertia()
    const reduced = !!el.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = firstRender || reduced ? 'auto' : 'smooth'
    if (typeof el.scrollTo === 'function') el.scrollTo({ left: target, behavior })
    else el.scrollLeft = target
  }, [index, count, scrollable])

  function startInertia(el: HTMLDivElement, initialVelocity: number) {
    const reduced = !!el.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || Math.abs(initialVelocity) < MIN_VELOCITY) return
    let velocity = Math.max(-2.6, Math.min(2.6, initialVelocity))
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(32, Math.max(1, now - last))
      last = now
      const before = el.scrollLeft
      el.scrollLeft -= velocity * dt
      velocity *= FRICTION ** (dt / 16.67)
      if (Math.abs(velocity) < STOP_VELOCITY || el.scrollLeft === before) {
        inertia.current = 0
        return
      }
      inertia.current = requestAnimationFrame(step)
    }
    inertia.current = requestAnimationFrame(step)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    stopInertia()
    suppressClick.current = false
    if (resetTimer.current != null) {
      window.clearTimeout(resetTimer.current)
      resetTimer.current = null
    }
    // En táctil el desplazamiento horizontal nativo ya ofrece inercia de sistema a 60–120 fps.
    if (!scrollable || event.pointerType === 'touch' || event.button !== 0) return
    const el = ref.current
    if (!el || el.scrollWidth <= el.clientWidth + 1) return

    cleanupDrag.current?.()
    const drag: PointerDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScroll: el.scrollLeft,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    }

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== drag.pointerId) return
      const dx = moveEvent.clientX - drag.startX
      if (!drag.moved) {
        if (Math.abs(dx) < DRAG_THRESHOLD) return
        drag.moved = true
        suppressClick.current = true
        el.dataset.dragging = 'true'
      }
      moveEvent.preventDefault()
      el.scrollLeft = drag.startScroll - dx
      const now = performance.now()
      const dt = now - drag.lastTime
      if (dt > 0) {
        const instant = (moveEvent.clientX - drag.lastX) / dt
        drag.velocity = drag.velocity * 0.6 + instant * 0.4
        drag.lastX = moveEvent.clientX
        drag.lastTime = now
      }
    }

    const finish = (endEvent?: PointerEvent) => {
      if (endEvent && endEvent.pointerId !== drag.pointerId) return
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      cleanupDrag.current = null
      delete el.dataset.dragging
      if (drag.moved) {
        // Si el puntero se soltó fuera de la tira, no llegará ningún click que limpie el bloqueo.
        resetTimer.current = window.setTimeout(() => {
          suppressClick.current = false
          resetTimer.current = null
        }, 0)
        if (endEvent?.type === 'pointerup') startInertia(el, drag.velocity)
      }
    }

    cleanupDrag.current = () => finish()
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }

  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (suppressClick.current && event.detail > 0) {
      event.stopPropagation()
      event.preventDefault()
    }
    suppressClick.current = false
  }

  function onDragStart(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  return {
    ref,
    onPointerDown,
    onClickCapture,
    onDragStart,
  }
}
