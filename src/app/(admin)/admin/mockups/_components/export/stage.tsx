// Draws any moment of a film, at the size of the file. Browsers that can draw a
// page on a canvas do it in a few ms; the rest make a picture of each moment,
// as when a slide is exported.

import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { momentAt, poseAt, scenesOf, type Slide } from '@/lib/mockup'
import { readyToFlatten } from '../Flat'
import { MockupCanvas } from '../MockupCanvas'
import { readyToMove } from '../Overlays'
import { restPainter } from '../painter'
import { ProjectorContext } from '../projector'
import { renderSlide, waitForImages } from '../renderSlide'
import { createReels } from './reels'

export type Stage = {
  /** Draws a time of the film, in ms. What it gives is only good until the next one. */
  draw: (time: number) => Promise<HTMLCanvasElement>
  close: () => void
}

/** What Chrome has for drawing on a canvas what there is in it. TypeScript does not know about it yet. */
type DrawingCanvas = HTMLCanvasElement & { content?: string; requestPaint?: () => void }
type DrawingContext = CanvasRenderingContext2D & { drawElementImage: (element: Element, x: number, y: number, width: number, height: number) => void }

function createDrawingCanvas(): Required<DrawingCanvas> | null {
  const canvas: DrawingCanvas = document.createElement('canvas')
  canvas.setAttribute('content', 'drawable')
  return canvas.content === 'drawable' && canvas.requestPaint ? (canvas as Required<DrawingCanvas>) : null
}

/** Whether pictures come out one after the other, or it takes its time for each. */
export const drawsFast = (): boolean => createDrawingCanvas() !== null

/**
 * @param host Element of the studio in which it is drawn. It has to be in sight: browsers draw nothing that is not.
 * @param width Px of the pictures.
 */
export function openStage(slides: Slide[], host: HTMLElement, { width, height }: { width: number; height: number }, signal: AbortSignal): Stage {
  const scenes = scenesOf({ slides })
  const reels = createReels()
  const at = (time: number) => {
    const { slideId, at: moment } = momentAt(scenes, time)
    const index = slides.findIndex(({ id }) => id === slideId)
    return { slide: slides[index], moment, pose: poseAt(slides, index, moment) }
  }

  const canvas = createDrawingCanvas()
  if (!canvas) {
    let last: HTMLCanvasElement | null = null
    return {
      async draw(time) {
        const { slide, moment, pose } = at(time)
        const picture = await renderSlide(slide, host, width, { pose, moment, reels })
        picture.style.cssText = 'display:block;width:100%;height:auto'
        last?.remove()
        host.append((last = picture))
        return picture
      },
      close() {
        last?.remove()
        reels.close()
        restPainter()
      },
    }
  }

  const { state } = slides[0]
  canvas.width = width
  canvas.height = height
  canvas.style.cssText = 'display:block;width:100%;height:auto'
  const box = document.createElement('div')
  box.setAttribute('drawable', '')
  box.style.cssText = `width:${state.width}px;height:${state.height}px`
  box.inert = true
  canvas.append(box)
  host.append(canvas)
  const context = canvas.getContext('2d') as DrawingContext
  const root = createRoot(box)

  const paint = () =>
    new Promise<void>((resolve, reject) => {
      const off = new AbortController()
      canvas.addEventListener(
        'paint',
        () => {
          off.abort()
          context.clearRect(0, 0, width, height)
          context.drawElementImage(box, 0, 0, width, height)
          resolve()
        },
        { signal: off.signal },
      )
      // With the window out of sight nothing is painted, and it may be left like that.
      signal.addEventListener(
        'abort',
        () => {
          off.abort()
          reject(signal.reason)
        },
        { signal: off.signal },
      )
      canvas.requestPaint()
    })

  /** The slide and the words that are on: only with others there may be new pictures to wait for. */
  let ready = ''
  return {
    async draw(time) {
      signal.throwIfAborted()
      const { slide, moment, pose } = at(time)
      const scene = `${slide.id}/${pose.clip?.id ?? ''}`
      if (scene !== ready) await Promise.all([readyToFlatten(slide), readyToMove(slide)])
      flushSync(() =>
        root.render(
          <ProjectorContext.Provider value={reels.projector}>
            <MockupCanvas slide={slide} width={state.width} paintWidth={width} empty="blank" pose={pose} flat="all" />
          </ProjectorContext.Provider>,
        ),
      )
      if (scene !== ready) {
        await waitForImages(box)
        await document.fonts.ready
        // The first time they are painted, some pictures are still on their way.
        await paint()
        ready = scene
      }
      await reels.show(slide, moment)
      await paint()
      return canvas
    },
    close() {
      root.unmount()
      canvas.remove()
      reels.close()
      restPainter()
    },
  }
}
