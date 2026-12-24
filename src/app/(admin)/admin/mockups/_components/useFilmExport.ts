'use client'

// What films are exported to, and the one that is being made.

import { useCallback, useState } from 'react'
import { findFilmFormat, reviveFilmChoice, slideHasContent } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import type { FilmOrder } from './export/makeFilm'
import { usePreference } from './preferences'
import { useStudio } from './useStudio'

export type FilmExport = ReturnType<typeof useFilmExport>

export function useFilmExport() {
  const { doc, pause } = useStudio()
  const [choice, setChoice] = usePreference('film', reviveFilmChoice)
  const [order, setOrder] = useState<FilmOrder | null>(null)

  /** Makes a file of the film as it is now, or only of one of its slides. */
  const start = useCallback(
    (slideId: string | null = null) => {
      const slides = doc.slides.filter(({ id }) => slideId === null || id === slideId)
      const { id: format, clear } = findFilmFormat(choice.format)
      if (!slides.some(slideHasContent)) return void toast.error('Añade una captura o un texto antes de exportar.')
      if (!clear && slides.some(({ state }) => state.backgroundId === 'transparent')) return void toast.error('MP4 no admite transparencia. Elige WebM o GIF.')
      pause()
      setOrder({ doc, format, slideId, bare: clear && choice.bare, ...choice.fine[format] })
    },
    [doc, pause, choice],
  )
  /** Gives up on it, or lets go of it once it is made. */
  const close = useCallback(() => setOrder(null), [])

  return { choice, setChoice, order, start, close }
}
