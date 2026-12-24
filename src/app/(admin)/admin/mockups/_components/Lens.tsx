'use client'

// The filter that looks at the scene through the lens of a portrait mode. An
// SVG filter, and not `backdrop-filter`, because it is the one that also comes
// out in the exported file.
//
// The browser works a step out again for each step that asks for it, so the
// heavy ones all start from the plain picture instead of building on each other.

import { memo, useMemo } from 'react'
import { RAMP_REACH, rampTable, type Focus, type Lens } from '@/lib/mockup'

type Size = { width: number; height: number }
type Channel = 'red' | 'green' | 'blue'

const CHANNELS: Channel[] = ['red', 'green', 'blue']

/** Keeps one colour channel and the shape of the picture. */
const only = (channel: Channel) => `${CHANNELS.map((row) => `${CHANNELS.map((c) => (row === channel && c === channel ? 1 : 0)).join(' ')} 0 0`).join(' ')} 0 0 0 1 0`

function brighten(brightness: number, saturation: number): string {
  const luma = [0.2126, 0.7152, 0.0722]
  const rows = luma.map((_, own) => luma.map((weight, i) => (brightness * (weight * (1 - saturation) + (i === own ? saturation : 0))).toFixed(4)).join(' ') + ' 0 0')
  return `${rows.join(' ')} 0 0 0 1 0`
}

/** Dots across the canvas, and past each of its edges so they blend with nothing. */
const RAMP_DOTS = 96
const RAMP_SKIRT = 2

/**
 * The ramp of distances every mask is cut from, white and more solid the
 * farther from the focus. A small bitmap: the filter copies it once per mask,
 * and an SVG would be drawn again at full size every time.
 */
function drawRamp({ x, y, reach, angle, stretch }: Focus, { width, height }: Size) {
  const dot = width / RAMP_DOTS
  const columns = RAMP_DOTS + RAMP_SKIRT * 2
  const rows = Math.ceil(height / dot) + RAMP_SKIRT * 2
  const area = { x: -RAMP_SKIRT * dot, y: -RAMP_SKIRT * dot, width: columns * dot, height: rows * dot }
  if (typeof document === 'undefined') return { ...area, href: undefined }

  const board = document.createElement('canvas')
  board.width = columns
  board.height = rows
  const g = board.getContext('2d')
  if (!g) return { ...area, href: undefined }
  const far = RAMP_REACH * reach
  const ramp = g.createRadialGradient(0, 0, 0, 0, 0, far)
  ramp.addColorStop(0, 'rgba(255, 255, 255, 0)')
  ramp.addColorStop(1, '#ffffff')
  g.translate(RAMP_SKIRT + x / dot, RAMP_SKIRT + y / dot)
  g.scale(1 / dot, 1 / dot)
  g.rotate((angle * Math.PI) / 180)
  g.scale(1, stretch)
  g.fillStyle = ramp
  // Past the last colour the gradient stays solid, so any large square will do.
  g.fillRect(-far * 4, -far * 4, far * 8, far * 8)
  return { ...area, href: board.toDataURL() }
}

/** Cuts a mask from the ramp; it fills up, or empties, between two distances. */
function Mask({ from, to, emptying, result }: { from: number; to: number; emptying?: boolean; result: string }) {
  return (
    <feComponentTransfer in="ramp" result={result}>
      <feFuncA type="table" tableValues={rampTable(from, to, emptying)} />
    </feComponentTransfer>
  )
}

/** One colour of the picture, moved aside. */
function Shifted({ channel, x, y }: { channel: Channel; x: number; y: number }) {
  return (
    <>
      <feColorMatrix in="lit" type="matrix" values={only(channel)} result={channel} />
      {/* Glass smears the colours it bends; a clean copy would look like a misprint. */}
      <feGaussianBlur in={channel} stdDeviation={`${Math.abs(x) * 0.4} ${Math.abs(y) * 0.4}`} result={`${channel}-soft`} />
      <feOffset in={`${channel}-soft`} dx={x} dy={y} result={`${channel}-moved`} />
      {/* The strip the shift uncovers keeps the colour it had. */}
      <feMerge result={`${channel}-all`}>
        <feMergeNode in={channel} />
        <feMergeNode in={`${channel}-moved`} />
      </feMerge>
    </>
  )
}

const Sum = ({ a, b, result }: { a: string; b: string; result: string }) => <feComposite in={a} in2={b} operator="arithmetic" k1={0} k2={1} k3={1} k4={0} result={result} />

/**
 * @param unit On-screen px of one px of the canvas.
 * @param opaque Whether the scene fills the canvas. Blurring lets the outside
 * in through the edges; in a full scene, making it solid again undoes that.
 */
export const LensFilter = memo(function LensFilter({ id, focus, lens, size, unit, opaque }: { id: string; focus: Focus; lens: Lens; size: Size; unit: number; opaque: boolean }) {
  const { x, y, reach, angle, stretch } = focus
  const { width, height } = size
  const ramp = useMemo(() => drawRamp({ x, y, reach, angle, stretch }, { width, height }), [x, y, reach, angle, stretch, width, height])
  const { blurs, edge, split, glow } = lens

  /** From the sharpest to the most blurred, each one through its own mask. */
  const layers = ['lit', ...(split ? ['fringe'] : []), ...blurs.map((_, i) => `far${i}`)]
  // Nothing below 62 % of light, everything above 95 %.
  const slope = (glow?.strength ?? 0) / 0.33

  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={width * unit} height={height * unit} colorInterpolationFilters="sRGB">
        <feImage href={ramp.href} x={ramp.x * unit} y={ramp.y * unit} width={ramp.width * unit} height={ramp.height * unit} preserveAspectRatio="none" result="ramp" />

        <Mask from={edge.from} to={edge.to} emptying result="near" />
        <feColorMatrix in="SourceGraphic" type="matrix" values={brighten(lens.brightness, lens.saturation)} result="bright" />
        <feComposite in="bright" in2="near" operator="in" result="bright" />
        <feMerge result="lit">
          <feMergeNode in="SourceGraphic" />
          <feMergeNode in="bright" />
        </feMerge>

        {split && (
          <>
            <Shifted channel="red" x={split.x * unit} y={split.y * unit} />
            <Shifted channel="blue" x={-split.x * unit} y={-split.y * unit} />
            <feColorMatrix in="lit" type="matrix" values={only('green')} result="green" />
            <Sum a="red-all" b="green" result="red-green" />
            <Sum a="red-green" b="blue-all" result="bent" />
            <Mask from={edge.from} to={edge.to} result="fringe-mask" />
            <feComposite in="bent" in2="fringe-mask" operator="in" result="fringe" />
          </>
        )}

        {blurs.map(({ sigma, from, to }, i) => (
          <BlurLevel key={i} index={i} source={split ? 'bent' : 'lit'} sigma={sigma * unit} from={from} to={to} opaque={opaque} />
        ))}

        <feMerge result="scene">
          {layers.map((name) => (
            <feMergeNode key={name} in={name} />
          ))}
        </feMerge>

        {glow && (
          <>
            <feComponentTransfer in="lit" result="highlights">
              <feFuncR type="linear" slope={slope} intercept={-0.62 * slope} />
              <feFuncG type="linear" slope={slope} intercept={-0.62 * slope} />
              <feFuncB type="linear" slope={slope} intercept={-0.62 * slope} />
            </feComponentTransfer>
            <feGaussianBlur in="highlights" stdDeviation={glow.sigma * unit} result="halo" />
            <feBlend in="halo" in2="scene" mode="screen" />
          </>
        )}
      </filter>
    </svg>
  )
})

/** The picture out of focus, only as far away as its mask says. */
function BlurLevel({ index, source, sigma, from, to, opaque }: { index: number; source: string; sigma: number; from: number; to: number; opaque: boolean }) {
  return (
    <>
      <feGaussianBlur in={source} stdDeviation={sigma} result={`blur${index}`} />
      {opaque && (
        <feComponentTransfer in={`blur${index}`} result={`blur${index}`}>
          <feFuncA type="linear" slope={1000} />
        </feComponentTransfer>
      )}
      <Mask from={from} to={to} result={`mask${index}`} />
      <feComposite in={`blur${index}`} in2={`mask${index}`} operator="in" result={`far${index}`} />
    </>
  )
}
