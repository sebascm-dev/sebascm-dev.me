'use client'

import { arePickedHidden, arrivalOf, copyPicked, duplicatePicked, hidePicked, packClips, pastePicked, removePicked, spanOf, unpackClips, type Added } from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { useClockHandle } from './player'
import { useStudio } from './useStudio'

/** What can be done to everything that is chosen on the timeline, from its menu or with the keyboard. */
export function useClips() {
  const { doc, picks, pick, setPicks, changeDoc, seek } = useStudio()
  const clock = useClockHandle()

  /** What comes of adding blocks is what is chosen next. */
  const show = (added: Added | null) => {
    if (!added) return toast.error('No queda sitio en la pista.')
    changeDoc(() => added.doc)
    const [only, another] = added.picks
    if (another) return setPicks(added.picks)
    const slide = added.doc.slides.find(({ id }) => id === only.slideId)!
    const move = only.kind === 'move' ? slide.animation.moves.find(({ id }) => id === only.id) : null
    seek({ slideId: slide.id, at: move ? arrivalOf(move) : spanOf(slide, only)!.start })
    pick(only)
  }

  return {
    hidden: arePickedHidden(doc, picks),
    /** The blocks as the text that goes to the clipboard, or null when none of what is chosen can be copied. */
    pack: () => {
      const copied = copyPicked(doc, picks)
      return copied.length > 0 ? packClips(copied) : null
    },
    /** Puts the blocks of a text where the film is; false when there are none in it. */
    paste: (text: string) => {
      const copied = unpackClips(text)
      if (copied) show(pastePicked(doc, copied, clock.get().moment))
      return copied !== null
    },
    duplicate: () => show(duplicatePicked(doc, picks)),
    toggle: () => changeDoc((d) => hidePicked(d, picks, !arePickedHidden(d, picks))),
    remove: () => changeDoc((d) => removePicked(d, picks)),
  }
}
