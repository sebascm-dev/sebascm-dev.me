'use client'

/* eslint-disable @next/next/no-img-element */
// next/image is deliberately avoided: the source is an in-memory data URL and
// html-to-image needs the plain <img> it serialises, not Next's optimiser.

import type { CSSProperties, ReactNode } from 'react'
import { GEOMETRY, PLACEHOLDER_ASPECT, type DevicePreset, type DeviceVariant } from '@/lib/mockup'
import { mixHex } from '@/lib/mockup/palette'

export type EmptyScreen = 'prompt' | 'wallpaper' | 'blank'

type Props = {
  device: DevicePreset
  variant: DeviceVariant
  /** Data URL of the screenshot, or null to draw a placeholder screen. */
  image: string | null
  /** Corner radius in on-screen px, for the screenshot and browser devices. */
  radius: number
  /** Size of one mockup em in on-screen px. */
  em: number
  /** box-shadow applied to the device body. */
  shadow: string
  /** background-image of the light reflection laid over the screen. */
  light: string
  /** What an empty screen shows: the drop prompt, a wallpaper in catalogues, or nothing in exports. */
  empty?: EmptyScreen
}

// Every measurement below is a fraction of the device width expressed in cqw,
// so the frame scales with the mockup and matches mockupAspect() exactly.
const cq = (fraction: number) => `${fraction * 100}cqw`

/** Brushed-metal shading derived from a single body colour. */
function metal(color: string): string {
  return `linear-gradient(145deg, ${mixHex(color, '#ffffff', 0.35)} 0%, ${color} 45%, ${mixHex(color, '#000000', 0.3)} 100%)`
}

/** Drop prompt drawn on an empty screen. Decorative: the whole device is the target. */
function Prompt({ em }: { em: number }) {
  const tile = 'absolute rounded-[22%] grid place-items-center'
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight" style={{ background: '#0e0e0e', gap: em * 0.5 }}>
      <div className="relative" style={{ width: em * 5.6, height: em * 4, marginBottom: em * 0.4 }}>
        <span className={tile} style={{ width: em * 3, height: em * 3, left: 0, top: em * 0.2, transform: 'rotate(-10deg)', background: 'linear-gradient(160deg, #4b4b4e, #262628)' }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="#8c8c90" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: '56%' }}>
            <rect x="4" y="5" width="16" height="14" rx="2.5" />
            <path d="M8 3v2M16 3v2M4 9h16" />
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
      <span style={{ fontSize: em, fontWeight: 500, color: 'rgba(240, 240, 240, 0.3)' }}>tu captura</span>
    </div>
  )
}

function Screen({
  image,
  fixed,
  light,
  em,
  empty,
  wallpaper,
}: {
  image: string | null
  /** True for devices with a fixed screen ratio: the image then fills it. */
  fixed: boolean
  light: string
  em: number
  empty: EmptyScreen
  wallpaper: string
}) {
  const overlay =
    light !== 'none' ? <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: light }} /> : null

  if (image) {
    return fixed ? (
      <>
        <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover object-top" />
        {overlay}
      </>
    ) : (
      <div className="relative">
        <img src={image} alt="" className="block w-full h-auto" />
        {overlay}
      </div>
    )
  }

  const content = empty === 'prompt' ? <Prompt em={em} /> : null
  return (
    <div className={fixed ? 'absolute inset-0' : 'relative w-full'} style={{ background: empty === 'wallpaper' ? wallpaper : '#0e0e0e', aspectRatio: fixed ? undefined : PLACEHOLDER_ASPECT }}>
      {content}
      {overlay}
    </div>
  )
}

/** Screens for the catalogue cards: our own backdrops, a different one per device. */
const WALLPAPERS = ['desktop-1', 'abstract-1', 'earth-3', 'desktop-6', 'abstract-10', 'earth-7', 'desktop-2', 'abstract-9', 'earth-1', 'desktop-11']
function wallpaperFor(device: DevicePreset): string {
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

export function DeviceFrame({ device, variant, image, radius, em, shadow, light, empty = 'prompt' }: Props) {
  const g = GEOMETRY
  const ratio = device.screen ? `${device.screen.width} / ${device.screen.height}` : undefined
  const wallpaper = wallpaperFor(device)
  const screen = (
    <Screen image={image} fixed={Boolean(device.screen)} light={light} em={em} empty={empty} wallpaper={wallpaper} />
  )

  switch (device.kind) {
    case 'screenshot':
      // Wrapped in Root like every other device: without a container ancestor,
      // the placeholder's cqw units silently fall back to the viewport width
      // and the text stops shrinking with the device.
      return (
        <Root>
          <div style={{ borderRadius: radius, boxShadow: shadow, overflow: 'hidden' }} className="relative leading-[0]">
            {screen}
          </div>
        </Root>
      )

    case 'browser': {
      const isLight = variant.id === 'light'
      const bar = isLight ? '#f1f5f9' : '#1e1e1e'
      const line = isLight ? '#e2e8f0' : '#2c2c2c'
      return (
        <Root>
          <div style={{ borderRadius: radius, boxShadow: shadow, overflow: 'hidden' }} className="leading-[0]">
            <div
              className="relative flex items-center"
              style={{ height: cq(g.browserBar), background: bar, boxShadow: `inset 0 -1px 0 ${line}`, gap: cq(0.0085), padding: `0 ${cq(0.015)}` }}
            >
              {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
                <span key={c} className="rounded-full shrink-0" style={{ width: cq(0.0115), height: cq(0.0115), background: c }} />
              ))}
              <span
                className="absolute left-1/2 -translate-x-1/2"
                style={{ width: cq(0.34), height: cq(0.024), borderRadius: cq(0.0065), background: isLight ? '#ffffff' : '#2b2b2d', boxShadow: `inset 0 0 0 1px ${line}` }}
              />
            </div>
            {screen}
          </div>
        </Root>
      )
    }

    case 'phone':
    case 'fold':
    case 'tablet': {
      const phone = device.kind === 'phone'
      const bezel = phone ? g.phoneBezel : g.tabletBezel
      const edge = phone ? 0.0125 : 0.007
      const outerRadius = phone ? (device.cutout === 'punch' ? 0.115 : 0.158) : device.kind === 'fold' ? 0.055 : 0.045
      const button = (side: 'left' | 'right', top: string, height: number) => (
        <span
          className="absolute"
          style={{ [side]: cq(-0.007), top, width: cq(0.012), height: cq(height), borderRadius: cq(0.004), background: `linear-gradient(90deg, ${mixHex(variant.color, '#000000', 0.45)}, ${mixHex(variant.color, '#ffffff', 0.12)})` }}
        />
      )
      return (
        <Root>
          {phone && (
            <>
              {device.cutout !== 'punch' && button('left', '17%', 0.055)}
              {device.cutout !== 'punch' && button('left', '24%', 0.105)}
              {device.cutout !== 'punch' && button('left', '31.5%', 0.105)}
              {device.cutout === 'punch' && button('right', '19%', 0.2)}
              {button('right', device.cutout === 'punch' ? '32%' : '26%', device.cutout === 'punch' ? 0.11 : 0.165)}
            </>
          )}
          <div
            className="relative"
            style={{
              padding: cq(edge),
              borderRadius: cq(outerRadius),
              background: metal(variant.color),
              // A light rim outside and a dark one inside read as a rounded edge.
              boxShadow: [`inset 0 0 0 ${cq(0.0025)} ${mixHex(variant.color, '#ffffff', 0.45)}`, `inset 0 0 ${cq(0.008)} ${cq(0.003)} rgba(0, 0, 0, 0.45)`, shadow !== 'none' ? shadow : null].filter(Boolean).join(', '),
            }}
          >
            <div style={{ padding: cq(bezel - edge), borderRadius: cq(outerRadius - edge), background: '#030303', boxShadow: `0 0 0 ${cq(0.002)} rgba(0, 0, 0, 0.7)` }}>
              <div className="relative overflow-hidden" style={{ aspectRatio: ratio, borderRadius: cq(outerRadius - bezel) }}>
                {screen}
                {device.kind === 'fold' && (
                  <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 pointer-events-none" style={{ width: '7%', background: 'linear-gradient(90deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.16) 45%, rgba(255, 255, 255, 0.12) 55%, rgba(0, 0, 0, 0))' }} />
                )}
                {phone && device.cutout === 'island' && (
                  <div className="absolute left-1/2 -translate-x-1/2 bg-black rounded-full" style={{ top: cq(0.028), width: cq(0.275), height: cq(0.08) }} />
                )}
                {phone && device.cutout === 'notch' && (
                  <div
                    className="absolute left-1/2 -translate-x-1/2 top-0 bg-black"
                    style={{ width: cq(0.4), height: cq(0.07), borderRadius: `0 0 ${cq(0.05)} ${cq(0.05)}` }}
                  />
                )}
                {device.cutout === 'punch' && (
                  <div className="absolute left-1/2 -translate-x-1/2 bg-black rounded-full" style={{ left: phone ? undefined : '75%', top: cq(phone ? 0.032 : 0.014), width: cq(phone ? 0.04 : 0.014), height: cq(phone ? 0.04 : 0.014) }} />
                )}
              </div>
            </div>
          </div>
          {device.kind === 'tablet' && (
            <span className="absolute left-1/2 -translate-x-1/2 rounded-full bg-[#1c1c20]" style={{ top: cq(0.0145), width: cq(0.008), height: cq(0.008) }} />
          )}
        </Root>
      )
    }

    case 'watch': {
      const band = mixHex(variant.color, '#000000', 0.45)
      const bandStyle: CSSProperties = {
        height: cq(g.watchBand),
        width: '72%',
        margin: '0 auto',
        background: `linear-gradient(90deg, ${mixHex(band, '#000000', 0.25)}, ${band} 50%, ${mixHex(band, '#000000', 0.25)})`,
      }
      return (
        <Root>
          <div style={{ ...bandStyle, borderRadius: `${cq(0.08)} ${cq(0.08)} 0 0` }} />
          <div style={{ padding: cq(0.015), borderRadius: device.round ? '50%' : cq(0.25), background: metal(variant.color), boxShadow: shadow }}>
            <div style={{ padding: cq(g.watchBezel - 0.015), borderRadius: device.round ? '50%' : cq(0.235), background: '#050505' }}>
              <div className="relative overflow-hidden" style={{ aspectRatio: ratio, borderRadius: device.round ? '50%' : cq(0.17) }}>
                {screen}
              </div>
            </div>
          </div>
          <div style={{ ...bandStyle, borderRadius: `0 0 ${cq(0.08)} ${cq(0.08)}` }} />
          <span className="absolute rounded-r-md" style={{ right: cq(-0.03), top: '42%', width: cq(0.035), height: cq(0.1), background: metal(variant.color) }} />
        </Root>
      )
    }

    case 'laptop': {
      const lidBezel = g.laptopLid * g.laptopBezel
      return (
        <Root>
          <div
            className="mx-auto"
            style={{
              width: cq(g.laptopLid),
              padding: cq(lidBezel),
              background: '#070707',
              borderRadius: `${cq(0.024)} ${cq(0.024)} 0 0`,
              boxShadow: `0 0 0 ${cq(0.0035)} ${mixHex(variant.color, '#000000', 0.15)}${shadow !== 'none' ? `, ${shadow}` : ''}`,
            }}
          >
            <div className="relative overflow-hidden" style={{ aspectRatio: ratio, borderRadius: cq(0.004) }}>
              {screen}
              {device.cutout === 'notch' && (
                <div className="absolute left-1/2 -translate-x-1/2 top-0 bg-[#070707]" style={{ width: cq(0.07), height: cq(0.014), borderRadius: `0 0 ${cq(0.006)} ${cq(0.006)}` }} />
              )}
            </div>
          </div>
          <div
            className="relative"
            style={{
              height: cq(g.laptopBase),
              background: `linear-gradient(180deg, ${mixHex(variant.color, '#ffffff', 0.4)} 0%, ${variant.color} 35%, ${mixHex(variant.color, '#000000', 0.35)} 100%)`,
              borderRadius: `${cq(0.004)} ${cq(0.004)} ${cq(0.05)} ${cq(0.05)} / ${cq(0.004)} ${cq(0.004)} ${cq(0.025)} ${cq(0.025)}`,
              boxShadow: shadow,
            }}
          >
            <div className="absolute left-1/2 -translate-x-1/2 top-0" style={{ width: cq(0.16), height: cq(0.012), background: mixHex(variant.color, '#000000', 0.25), borderRadius: `0 0 ${cq(0.01)} ${cq(0.01)}` }} />
          </div>
        </Root>
      )
    }

    case 'monitor': {
      // A generic display that adapts to the screenshot: thin bezel, slim stand.
      const body = variant.color
      return (
        <Root>
          <div style={{ padding: cq(g.monitorBezel), borderRadius: cq(0.012), background: body, boxShadow: shadow }}>
            <div className="relative overflow-hidden" style={{ borderRadius: cq(0.004) }}>
              {screen}
            </div>
          </div>
          <div className="mx-auto" style={{ width: cq(0.05), height: cq(g.monitorNeck), background: `linear-gradient(90deg, ${mixHex(body, '#000000', 0.2)}, ${mixHex(body, '#ffffff', 0.15)}, ${mixHex(body, '#000000', 0.2)})` }} />
          <div className="mx-auto" style={{ width: cq(0.22), height: cq(g.monitorFoot), background: body, borderRadius: `${cq(0.006)} ${cq(0.006)} ${cq(0.003)} ${cq(0.003)}` }} />
        </Root>
      )
    }

    case 'desktop': {
      const chin = device.chin ?? g.desktopChin
      // The iMac pairs a light front bezel with a coloured chin; pro displays
      // use a dark bezel, and a flat-chin display is one uniform dark slab.
      const flat = device.chin !== undefined
      const bezelColor = device.bezel === 'dark' ? '#0b0b0b' : '#f2f2f4'
      return (
        <Root>
          <div
            className="overflow-hidden"
            style={{
              borderRadius: cq(0.02),
              boxShadow: `0 0 0 ${cq(0.003)} ${mixHex(variant.color, '#000000', 0.1)}${shadow !== 'none' ? `, ${shadow}` : ''}`,
            }}
          >
            <div style={{ padding: `${cq(g.desktopBezel)} ${cq(g.desktopBezel)} 0`, background: bezelColor }}>
              <div className="relative overflow-hidden bg-black" style={{ aspectRatio: ratio, borderRadius: cq(0.004) }}>
                {screen}
              </div>
            </div>
            <div style={{ height: cq(chin), background: flat ? bezelColor : metal(variant.color) }} />
          </div>
          <div
            className="mx-auto"
            style={{
              width: cq(0.22),
              height: cq(g.desktopStand - 0.03),
              background: metal(variant.color),
              clipPath: 'polygon(12% 0, 88% 0, 100% 100%, 0 100%)',
            }}
          />
          <div className="mx-auto" style={{ width: cq(0.3), height: cq(0.03), background: metal(variant.color), borderRadius: cq(0.006) }} />
        </Root>
      )
    }
  }
}
