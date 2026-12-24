// What stands for each way of moving, on its card and on the buttons of the
// panels. Those that go somewhere point where things go, not where they are.

import type { ComponentType } from 'react'
import {
  IconAperture,
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconArrowsShuffle,
  IconBolt,
  IconBounceLeft,
  IconBounceRight,
  IconChevronsDown,
  IconChevronsUp,
  IconCursorText,
  IconEye,
  IconEyeOff,
  IconGrain,
  IconHeartbeat,
  IconLetterCase,
  IconSparkles,
  IconSparkles2,
  IconStairsDown,
  IconStars,
  IconWaveSine,
  IconZoomIn,
  IconZoomOut,
} from '@tabler/icons-react'
import type { EmphasisId, MockupMotionId, Passing, TextMotionId, TransitionId } from '@/lib/mockup'
import { IconGlint } from './icons'

type Icon = ComponentType<{ size?: number; className?: string }>
/** When it comes and, where it is not the same, when it goes. */
type Both = [enter: Icon, exit?: Icon]

const MOCKUP: Record<MockupMotionId, Both> = {
  fade: [IconGrain],
  focus: [IconAperture],
  'zoom-in': [IconZoomIn, IconZoomOut],
  'zoom-out': [IconZoomOut, IconZoomIn],
  left: [IconArrowRight, IconArrowLeft],
  right: [IconArrowLeft, IconArrowRight],
  top: [IconArrowDown, IconArrowUp],
  bottom: [IconArrowUp, IconArrowDown],
  rise: [IconChevronsUp, IconChevronsDown],
  drop: [IconChevronsDown, IconChevronsUp],
  pop: [IconBounceRight, IconBounceLeft],
  emerge: [IconSparkles],
  reveal: [IconEye, IconEyeOff],
}

const TEXT: Record<TextMotionId, Both> = {
  fade: [IconGrain],
  typewriter: [IconCursorText],
  focus: [IconAperture],
  pop: [IconBounceRight, IconBounceLeft],
  cascade: [IconStairsDown],
  scatter: [IconArrowsShuffle],
  reveal: [IconEye, IconEyeOff],
  'fade-up': [IconArrowUp, IconArrowDown],
  'fade-down': [IconArrowDown, IconArrowUp],
  'slide-left': [IconArrowLeft, IconArrowRight],
  'slide-right': [IconArrowRight, IconArrowLeft],
  rise: [IconChevronsUp, IconChevronsDown],
  drop: [IconChevronsDown, IconChevronsUp],
  'zoom-in': [IconZoomIn, IconZoomOut],
  'zoom-out': [IconZoomOut, IconZoomIn],
  'letters-rise': [IconLetterCase],
}

const iconOf = ([enter, exit]: Both, passing: Passing): Icon => (passing === 'exit' && exit) || enter
export const mockupMotionIcon = (id: MockupMotionId, passing: Passing): Icon => iconOf(MOCKUP[id], passing)
export const textMotionIcon = (id: TextMotionId, passing: Passing): Icon => iconOf(TEXT[id], passing)

export const EMPHASIS_ICONS: Record<EmphasisId, Icon> = { wave: IconWaveSine, shimmer: IconSparkles2, twinkle: IconStars, pulse: IconHeartbeat, grow: IconArrowsMaximize, shrink: IconArrowsMinimize }
export const TRANSITION_ICONS: Record<TransitionId, Icon> = { left: IconArrowLeft, right: IconArrowRight, zoom: IconZoomIn, flash: IconBolt, blink: IconGlint }
