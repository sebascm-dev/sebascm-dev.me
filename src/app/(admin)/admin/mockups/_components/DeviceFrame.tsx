'use client'

/* eslint-disable @next/next/no-img-element */
// next/image is deliberately avoided: the source is an in-memory data URL and
// html-to-image needs the plain <img> it serialises, not Next's optimiser.

import type { CSSProperties, ReactNode } from 'react'
import { IconPhotoPlus } from '@tabler/icons-react'
import { BARE_FINISH, DEFAULT_WINDOW, PLACEHOLDER_ASPECT, deviceArt, deviceArtUrl, mockupAspect, wallpaperUrl, windowRatio, type Area, type DevicePreset, type DeviceVariant, type WindowOptions } from '@/lib/mockup'
import { BrowserFrame } from './devices/BrowserFrame'
import { FlatDrawing } from './Flat'
import { Projection, type Film } from './Projection'
import css from './studio.module.css'
import { cx } from './ui'

export type EmptyScreen = 'prompt' | 'wallpaper' | 'blank'

/** What a click on the device does. */
export type ScreenHint = {
  label: string
  detail: string
  /** Middle of the part of the screen in sight, in px; that of the whole screen by default. */
  middle?: number
}

type Props = {
  device: DevicePreset
  variant: DeviceVariant
  /** Laid on its side. The shadow is then drawn as if it were upright. */
  landscape?: boolean
  /** Data URL of the screenshot, or null to draw a placeholder screen. */
  image: string | null
  /** The video whose first frame it is, if it is one. */
  film?: Film
  /** Where the screenshot goes on a screen with a shape of its own; it fills it from its top by default. */
  place?: Area | null
  /** Colour of what the screenshot does not cover. */
  matte?: string
  /** Corner radius in on-screen px, for the devices without a body. */
  radius: number | string
  /** Size of one mockup em in on-screen px. */
  em: number
  /** box-shadow applied to the device body, unless it is not a slab. */
  shadow: string
  /** background-image of the light reflection laid over the screen. */
  light: string
  /** What an empty screen shows: the drop prompt, a wallpaper in catalogues, or nothing in exports. */
  empty?: EmptyScreen
  /** Size of the controls and shape of a browser window, and its address. */
  look?: WindowOptions
  url?: string
  /** Shown over the screen while the pointer is on the device. */
  hint?: ScreenHint
  /** Pixels of a file it takes across, for its body to be drawn as a flat picture. */
  pixels?: number
}

// Lengths are fractions of the device width expressed in cqw, so the frame
// scales with the mockup and matches mockupAspect() exactly.
const cq = (fraction: number) => `${fraction * 100}cqw`

/** Drop prompt drawn on an empty screen. Decorative: the whole device is the target. */
function Prompt({ em }: { em: number }) {
  const tile = 'absolute rounded-[22%] grid place-items-center'
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight" style={{ background: '#0e0e0e', gap: em * 0.5 }}>
      <div className="relative" style={{ width: em * 5.6, height: em * 4, marginBottom: em * 0.4 }}>
        <span className={tile} style={{ width: em * 3, height: em * 3, left: 0, top: em * 0.2, transform: 'rotate(-10deg)', background: 'linear-gradient(160deg, #4b4b4e, #262628)' }}>
          <svg viewBox="0 0 24 24" fill="#8c8c90" style={{ width: '60%' }}>
            <rect x="2.5" y="6" width="13" height="12" rx="3" />
            <path d="M17 10.6l3.4-2.3a.7.7 0 011.1.6v6.2a.7.7 0 01-1.1.6L17 13.4z" />
          </svg>
        </span>
        <span className={tile} style={{ width: em * 3.2, height: em * 3.2, right: 0, top: em * 0.1, transform: 'rotate(8deg)', background: 'linear-gradient(160deg, #77777b, #3c3c3f)', boxShadow: `0 ${em * 0.2}px ${em * 0.7}px rgba(0, 0, 0, 0.5)` }}>
          <svg viewBox="0 0 24 24" fill="#d6d6d9" style={{ width: '62%' }}>
            <circle cx="8.5" cy="8.5" r="2.2" />
            <path d="M3 19l5.6-6.4a1.4 1.4 0 012.1 0l2.3 2.6 2.2-2.4a1.4 1.4 0 012.1 0L21 17.4V19a1 1 0 01-1 1H4a1 1 0 01-1-1z" />
          </svg>
        </span>
        <span className="absolute grid place-items-center rounded-full bg-white" style={{ width: em * 1.5, height: em * 1.5, left: em * 2.15, bottom: 0, boxShadow: `0 ${em * 0.1}px ${em * 0.5}px rgba(0, 0, 0, 0.45)` }}>
          <svg viewBox="0 0 12 12" stroke="#0e0e0e" strokeWidth="1.8" strokeLinecap="round" style={{ width: '58%' }}>
            <path d="M6 2v8M2 6h8" />
          </svg>
        </span>
      </div>
      <span style={{ fontSize: em * 2, fontWeight: 500, letterSpacing: '-0.02em', color: 'rgba(240, 240, 240, 0.42)' }}>Suelta o pega</span>
      <span style={{ fontSize: em, fontWeight: 500, color: 'rgba(240, 240, 240, 0.3)' }}>tu captura o tu vídeo</span>
    </div>
  )
}

/** Opaque over an empty screen, which has a prompt of its own. */
function Hint({ label, detail, middle, em, veil }: ScreenHint & { em: number; veil: string }) {
  return (
    <div className={`${css.hint} absolute inset-0 pointer-events-none leading-tight`} style={{ background: veil }}>
      <div className="absolute inset-x-0 flex flex-col items-center text-center" style={{ top: middle ?? '50%', transform: 'translateY(-50%)', gap: em * 0.35 }}>
        <IconPhotoPlus size={em * 2.4} color="#ffffff" />
        <span style={{ fontSize: em * 1.75, fontWeight: 500, letterSpacing: '-0.02em', color: 'rgba(240, 240, 240, 0.8)' }}>{label}</span>
        <span style={{ fontSize: em * 0.95, fontWeight: 500, color: 'rgba(240, 240, 240, 0.55)' }}>{detail}</span>
      </div>
    </div>
  )
}

function Screen({
  image,
  film,
  place,
  matte,
  fixed,
  light,
  em,
  empty,
  backdrop,
  hint,
}: Pick<Props, 'image' | 'film' | 'place' | 'matte' | 'hint'> & {
  /** True when the screen has a shape of its own: the image then fills it. */
  fixed: boolean
  light: string
  em: number
  empty: EmptyScreen
  /** What shows behind the prompt. */
  backdrop: string
}) {
  const overlay = (
    <>
      {light !== 'none' && <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: light }} />}
      {hint && <Hint {...hint} em={em} veil={image ? 'rgba(14, 14, 14, 0.88)' : '#0e0e0e'} />}
    </>
  )

  if (image) {
    /** The picture and, over it, what moves in it. */
    const picture = (className: string, style?: CSSProperties, over = className) => (
      <>
        <img src={image} alt="" className={cx(className, film && css.poster)} style={style} />
        {film && <Projection key={`${film.slideId}/${film.footage.file}`} film={film} className={over} style={style} />}
      </>
    )
    return fixed ? (
      <>
        {place ? (
          <div className="absolute inset-0 overflow-clip" style={{ background: matte }}>
            {picture('absolute max-w-none', { left: `${place.left}%`, top: `${place.top}%`, width: `${place.width}%`, height: `${place.height}%` })}
          </div>
        ) : (
          picture('absolute inset-0 w-full h-full object-cover object-top')
        )}
        {overlay}
      </>
    ) : (
      <div className="relative">
        {picture('block w-full h-auto', undefined, 'absolute inset-0 w-full h-full')}
        {overlay}
      </div>
    )
  }

  const content = empty === 'prompt' ? <Prompt em={em} /> : null
  return (
    <div className={fixed ? 'absolute inset-0' : 'relative w-full'} style={{ background: backdrop, aspectRatio: fixed ? undefined : PLACEHOLDER_ASPECT }}>
      {content}
      {overlay}
    </div>
  )
}

/** Pictures for the devices of the catalogue without a finish of their own. */
const WALLPAPERS = ['desktop-1', 'abstract-1', 'earth-3', 'desktop-6', 'abstract-10', 'earth-7', 'desktop-2', 'abstract-9', 'earth-1', 'desktop-11']
function wallpaperFor(device: DevicePreset, variant: DeviceVariant): string {
  if (device.screen) return `url("${wallpaperUrl(device, variant.id === BARE_FINISH ? device.variants[0] : variant)}") center / cover`
  const index = [...device.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % WALLPAPERS.length
  return `url("/images/mockups/fondos/${WALLPAPERS[index]}-mini.webp") center / cover`
}

function Root({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="relative w-full" style={{ containerType: 'inline-size', ...style }}>
      {children}
    </div>
  )
}

/**
 * Lays a device on its left side, whatever it is drawn with, and turns the
 * content of its screen back.
 */
function Sideways({ aspect, children }: { /** Width / height of the upright device. */ aspect: number; children: ReactNode }) {
  return (
    <div className="relative w-full" style={{ containerType: 'inline-size', aspectRatio: 1 / aspect }}>
      <div className="absolute left-1/2 top-1/2" style={{ width: cq(aspect), transform: 'translate(-50%, -50%) rotate(-90deg)' }}>
        {children}
      </div>
    </div>
  )
}

export function DeviceFrame({ landscape = false, ...props }: Props) {
  if (!landscape || !props.device.screen) return <UprightFrame {...props} turned={false} />
  const aspect = mockupAspect(props.device, null, { ...DEFAULT_WINDOW, variantId: props.variant.id })
  return (
    <Sideways aspect={aspect}>
      <UprightFrame {...props} pixels={props.pixels && props.pixels * aspect} turned />
    </Sideways>
  )
}

/** A device with a body: its drawing goes over the screenshot, with a hole where the screen is. */
function DrawnFrame({ device, variant, shadow, pixels, children }: Pick<Props, 'device' | 'variant' | 'shadow' | 'pixels'> & { children: ReactNode }) {
  const art = deviceArt(device, variant.id)
  if (!art) return null
  const { height, picture, radius: [above, below], corner, margin } = art
  const url = deviceArtUrl(device, variant)
  const across = (value: number) => `${value / 10}%`
  const down = (value: number) => `${(value / height) * 100}%`
  const body = {
    className: 'absolute max-w-none pointer-events-none',
    style: { left: across(-margin), top: down(-margin), width: across(1000 + 2 * margin), height: down(height + 2 * margin) },
  }
  return (
    <Root style={{ aspectRatio: 1000 / height }}>
      {corner !== undefined && shadow !== 'none' && <div className="absolute inset-0" style={{ borderRadius: cq(corner / 1000), boxShadow: shadow }} />}
      <div
        className="absolute overflow-clip"
        style={{
          left: across(picture.x),
          top: down(picture.y),
          width: across(picture.width),
          height: down(picture.height),
          borderRadius: `${cq(above / 1000)} ${cq(above / 1000)} ${cq(below / 1000)} ${cq(below / 1000)}`,
          // Under the body, for the pixel that rounding may leave between both.
          boxShadow: picture.x > 0 ? `0 0 0 ${cq(0.004)} #000` : undefined,
        }}
      >
        {children}
      </div>
      {url && (pixels ? <FlatDrawing url={url} pixels={pixels * (1 + margin / 500)} {...body} /> : <img src={url} alt="" draggable={false} {...body} />)}
    </Root>
  )
}

function UprightFrame({ turned, device, variant, image, film, place, matte, radius, em, shadow, light, empty = 'prompt', look = DEFAULT_WINDOW, url = '', hint, pixels }: Omit<Props, 'landscape'> & { turned: boolean }) {
  const fixed = Boolean(device.screen) || (device.kind === 'browser' && windowRatio(look.ratio) !== null)
  const picture = <Screen image={image} film={film} place={place} matte={matte} fixed={fixed} light={light} em={em} empty={empty} backdrop={empty === 'wallpaper' ? wallpaperFor(device, variant) : '#0e0e0e'} hint={hint} />
  const sides = device.screen ? device.screen.width / device.screen.height : 1
  const screen = turned ? (
    <div className="absolute left-1/2 top-1/2" style={{ width: `${100 / sides}%`, height: `${100 * sides}%`, transform: 'translate(-50%, -50%) rotate(90deg)' }}>
      {picture}
    </div>
  ) : (
    picture
  )

  if (device.screen) {
    return (
      <DrawnFrame device={device} variant={variant} shadow={shadow} pixels={pixels}>
        {screen}
      </DrawnFrame>
    )
  }
  // Wrapped in Root like the drawn ones: without a container ancestor, the
  // placeholder's cqw units silently fall back to the viewport width and the
  // text stops shrinking with the device.
  return (
    <Root>
      {device.kind === 'browser' ? (
        <BrowserFrame variantId={variant.id} options={look} url={url} radius={radius} shadow={shadow} pixels={pixels}>
          {screen}
        </BrowserFrame>
      ) : (
        <div style={{ borderRadius: radius, boxShadow: shadow, overflow: 'clip' }} className="relative leading-[0]">
          {screen}
        </div>
      )}
    </Root>
  )
}
