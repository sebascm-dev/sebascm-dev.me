'use client'

// Lo que crece junto a la senda está repartido sin saber dónde caerán las capturas, que van con el texto. Aquí se
// quita lo que las pisa, y lo de cada parada que tape a la de al lado o al tablón con el nombre.

import { useLayoutEffect, useRef } from 'react'

/** Aire que se deja alrededor de cada captura, en píxeles */
const MARGIN = 36

/** Dónde está una planta ya crecida, aunque ahora esté brotando */
function grownBox(piece: HTMLElement) {
  const { left, top } = piece.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }
  const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = piece
  return { left: left + offsetLeft, top: top + offsetTop, right: left + offsetLeft + offsetWidth, bottom: top + offsetTop + offsetHeight }
}

export default function PlotClear() {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const page = ref.current?.closest('article')
    if (!page) return
    const clear = () => {
      const stops = [...page.querySelectorAll('[data-plot-flight], [data-plot-stop]')]
      const sign = page.querySelector('[data-plot-sign]')
      const boxes = new Map([...stops, ...(sign ? [sign] : [])].map((element) => [element, element.getBoundingClientRect()]))
      const hits = [...page.querySelectorAll<HTMLElement>('[data-plot-along]')].map((piece) => {
        const box = grownBox(piece)
        const margin = piece.dataset.plotAlong === 'path' ? MARGIN : MARGIN / 2
        const isHit = [...boxes].some(([element, { left, right, top, bottom }]) =>
          !element.contains(piece) && box.left < right + margin && box.right > left - margin && box.top < bottom + margin && box.bottom > top - margin)
        return [piece, isHit] as const
      })
      for (const [piece, isHit] of hits) piece.style.visibility = isHit ? 'hidden' : ''
    }
    clear()
    const observer = new ResizeObserver(clear)
    observer.observe(page)
    return () => observer.disconnect()
  }, [])

  return <span ref={ref} hidden />
}
