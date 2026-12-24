import type { CSSProperties } from 'react'
import { BARE_FINISH, DEFAULT_WINDOW, deviceArt, mockupAspect, mockupEm, windowRadius, type DeviceKind, type DevicePreset, type DeviceVariant } from '@/lib/mockup'
import { DeviceFrame } from './DeviceFrame'
import { buildWindowShell } from './shells'

/** Drawing of a device that fits a box, or as wide as asked when no height is given. */
export function DeviceThumb({ device, variant, landscape = false, image = null, imageAspect = null, width, height }: { device: DevicePreset; variant: DeviceVariant; landscape?: boolean; image?: string | null; imageAspect?: number | null; width: number; height?: number }) {
  const aspect = mockupAspect(device, imageAspect, { ...DEFAULT_WINDOW, variantId: variant.id, landscape })
  const own = height ? Math.min(width, height * aspect) : width
  const em = mockupEm(own, aspect)
  const browser = device.kind === 'browser'
  const shell = browser ? buildWindowShell(variant.id, em) : null
  const radius = browser ? windowRadius(variant.id, DEFAULT_WINDOW.scale) * own : own * 0.03
  return (
    <span aria-hidden className="grid place-items-center pointer-events-none" style={{ width, height }}>
      <span className="block box-content" style={{ width: own, padding: shell?.padding, background: shell?.background, borderRadius: radius + (shell?.padding ?? 0) }}>
        <DeviceFrame device={device} variant={variant} landscape={landscape} image={image} radius={device.kind === 'resting' ? `${radius}px ${radius}px 0 0` : radius} em={em} shadow="none" light="none" empty="wallpaper" />
      </span>
    </span>
  )
}

/** Where a device goes in the picture of a finish, in parts of its width: mostly its top shows. */
const PEEK: Record<DeviceKind, { width: number; top: number }> = {
  screenshot: { width: 1, top: 0 },
  resting: { width: 1, top: 0 },
  browser: { width: 1.65, top: 0.2 },
  phone: { width: 0.62, top: 0.15 },
  fold: { width: 0.8, top: 0.12 },
  tablet: { width: 0.75, top: 0.15 },
  laptop: { width: 0.86, top: 0.14 },
  desktop: { width: 0.78, top: 0.1 },
  watch: { width: 0.6, top: -0.03 },
}

/** One finish of a device in a box it fills, `width` px wide. */
export function FinishPicture({ device, variant, width }: { device: DevicePreset; variant: DeviceVariant; width: number }) {
  const peek = PEEK[device.kind]
  const own = peek.width * width
  const left = device.kind === 'browser' ? width * 0.2 : (width - own) / 2
  const place: CSSProperties = { left, top: peek.top * width, width: own }
  const bare = variant.id === BARE_FINISH && deviceArt(device, variant.id)
  if (!bare) {
    return (
      <span className="absolute" style={place}>
        <DeviceThumb device={device} variant={variant} width={own} />
      </span>
    )
  }
  // The screen alone has nothing of its own to show: a slab, and the hint that
  // it is the finish that looks right however it is turned.
  return (
    <span aria-hidden>
      <span className="absolute" style={{ ...place, top: Math.max(0.14, peek.top) * width, height: (own * bare.height) / 1000, borderRadius: ((bare.corner ?? 0) * own) / 1000, background: 'linear-gradient(135deg, #4a4a4a, #1c1c1c 70%)' }} />
      <span className="absolute font-semibold leading-none text-[#9a9a9a]" style={{ right: width * 0.1, bottom: width * 0.1, fontSize: Math.max(9, width * 0.17) }}>
        3D
      </span>
    </span>
  )
}
