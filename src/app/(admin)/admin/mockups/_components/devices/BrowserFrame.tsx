'use client'

// Browser windows. Measurements are those of a window 1440 px wide.

import type { CSSProperties, ReactNode } from 'react'
import {
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconCircleArrowDown,
  IconCopy,
  IconDotsVertical,
  IconLayoutSidebar,
  IconLockFilled,
  IconPlus,
  IconReload,
  IconShare2,
  IconShieldHalfFilled,
  IconStar,
  IconWorld,
  IconX,
  type Icon,
} from '@tabler/icons-react'
import { addressParts, browserBar, browserStyle, windowRatio, type WindowOptions } from '@/lib/mockup'
import { FlatIcon } from '../Flat'

const REFERENCE_WIDTH = 1440

type Tones = {
  /** Behind the tabs; only Chrome has them on a row of their own. */
  strip: string
  bar: string
  field: string
  icon: string
  text: string
  line: string
}

const TONES: Record<'safari' | 'chrome', { light: Tones; dark: Tones }> = {
  safari: {
    light: { strip: '', bar: 'linear-gradient(180deg, #fbfbfc, #f2f2f4)', field: '#e6e6e9', icon: '#6d6d72', text: '#2a2a2d', line: '#d3d3d7' },
    dark: { strip: '', bar: 'linear-gradient(180deg, #3a3a3d, #323235)', field: '#1f1f22', icon: '#a9a9af', text: '#ededf0', line: '#1b1b1d' },
  },
  chrome: {
    light: { strip: '#dce2eb', bar: '#ffffff', field: '#eef1f6', icon: '#50545a', text: '#1f2328', line: '#e1e5ea' },
    dark: { strip: '#1b1c1f', bar: '#35363a', field: '#1f2023', icon: '#c4c7cb', text: '#e8eaed', line: '#47484d' },
  },
}

type Unit = (px: number) => string
/** @property pixels Those of a file for each px of the window, for its icons to be drawn as flat pictures. */
type BarProps = { u: Unit; tones: Tones; height: number; url: string; pixels?: number }

function Glyph({ icon: Drawing, size, color, u, pixels, stroke = 1.6, dim = false, style }: { icon: Icon; size: number; color: string; u: Unit; pixels?: number; stroke?: number; dim?: boolean; style?: CSSProperties }) {
  const box = { width: u(size), height: u(size), flexShrink: 0, opacity: dim ? 0.45 : 1, ...style }
  return pixels ? <FlatIcon icon={Drawing} color={color} stroke={stroke} pixels={size * pixels} style={box} /> : <Drawing stroke={stroke} color={color} style={box} />
}

function TrafficLights({ u }: { u: Unit }) {
  return (
    <span className="flex items-center shrink-0" style={{ gap: u(9) }}>
      {['#ff5f57', '#febc2e', '#28c840'].map((color) => (
        <span key={color} className="rounded-full" style={{ width: u(14), height: u(14), background: color, boxShadow: `inset 0 0 0 ${u(0.8)} rgba(0, 0, 0, 0.14)` }} />
      ))}
    </span>
  )
}

function SafariBar({ u, tones, height, url, pixels }: BarProps) {
  const { host } = addressParts(url)
  const icon = { color: tones.icon, u, pixels }
  return (
    <div
      className="grid items-center"
      style={{ height: u(height), padding: `0 ${u(24)} 0 ${u(22)}`, gap: u(16), gridTemplateColumns: `minmax(max-content, 1fr) minmax(0, ${u(516)}) minmax(max-content, 1fr)`, background: tones.bar, boxShadow: `inset 0 ${u(-1)} 0 ${tones.line}` }}
    >
      <span className="flex items-center" style={{ gap: u(12) }}>
        <TrafficLights u={u} />
        <Glyph icon={IconLayoutSidebar} size={23} {...icon} style={{ marginLeft: u(18) }} />
        <Glyph icon={IconChevronLeft} size={25} stroke={2} {...icon} style={{ marginLeft: u(6) }} />
        <Glyph icon={IconChevronRight} size={25} stroke={2} dim {...icon} />
      </span>
      <span className="flex items-center min-w-0" style={{ gap: u(10) }}>
        <Glyph icon={IconShieldHalfFilled} size={18} {...icon} />
        <span className="relative flex-1 min-w-0 flex items-center justify-center" style={{ height: u(33), borderRadius: u(8), background: tones.field, gap: u(5), padding: `0 ${u(34)}` }}>
          {host && (
            <>
              <Glyph icon={IconLockFilled} size={13} {...icon} />
              <span className="truncate" style={{ fontSize: u(15.5), lineHeight: 1.4, color: tones.text, fontWeight: 400, letterSpacing: '-0.005em' }}>
                {host}
              </span>
            </>
          )}
          <Glyph icon={IconReload} size={16} {...icon} style={{ position: 'absolute', right: u(9), top: '50%', transform: 'translateY(-50%)' }} />
        </span>
      </span>
      <span className="flex items-center justify-end" style={{ gap: u(22) }}>
        <Glyph icon={IconCircleArrowDown} size={22} {...icon} />
        <Glyph icon={IconShare2} size={22} {...icon} />
        <Glyph icon={IconPlus} size={23} stroke={1.8} {...icon} />
        <Glyph icon={IconCopy} size={22} {...icon} />
      </span>
    </div>
  )
}

/** The quarter of a circle that joins a tab with the bar below. */
const TabFoot = ({ side, color, u }: { side: 'left' | 'right'; color: string; u: Unit }) => (
  <span className="absolute bottom-0" style={{ [side]: u(-11), width: u(11.5), height: u(11), background: `radial-gradient(circle at ${side === 'left' ? '0 0' : '100% 0'}, transparent ${u(10.5)}, ${color} ${u(11)})` }} />
)

function ChromeBar({ u, tones, height, url, pixels }: BarProps) {
  const { host, path } = addressParts(url)
  const icon = { color: tones.icon, u, pixels }
  const text: CSSProperties = { fontSize: u(15.5), lineHeight: 1.4, fontWeight: 400, letterSpacing: '-0.005em', color: tones.text }
  const strip = height * 0.51
  return (
    <div style={{ height: u(height) }}>
      <div className="flex items-end" style={{ height: u(strip), background: tones.strip, paddingLeft: u(22) }}>
        <span className="flex items-center h-full">
          <TrafficLights u={u} />
        </span>
        <span className="relative flex items-center min-w-0" style={{ width: u(300), height: u(strip - 8), marginLeft: u(26), padding: `0 ${u(14)}`, gap: u(9), borderRadius: `${u(11)} ${u(11)} 0 0`, background: tones.bar }}>
          <TabFoot side="left" color={tones.bar} u={u} />
          <TabFoot side="right" color={tones.bar} u={u} />
          {host && <Glyph icon={IconWorld} size={18} {...icon} />}
          <span className="flex-1 min-w-0 truncate" style={text}>
            {host}
          </span>
          <Glyph icon={IconX} size={17} stroke={2} {...icon} />
        </span>
        <span className="flex items-center" style={{ height: u(strip - 8), marginLeft: u(20) }}>
          <Glyph icon={IconPlus} size={20} stroke={2} {...icon} />
        </span>
      </div>
      <div className="flex items-center" style={{ height: u(height - strip), background: tones.bar, padding: `0 ${u(18)}`, gap: u(20), boxShadow: `inset 0 ${u(-1)} 0 ${tones.line}` }}>
        <Glyph icon={IconArrowLeft} size={22} stroke={1.9} {...icon} />
        <Glyph icon={IconArrowRight} size={22} stroke={1.9} dim {...icon} />
        <Glyph icon={IconReload} size={21} stroke={1.9} {...icon} />
        <span className="flex-1 min-w-0 flex items-center" style={{ height: u(37), borderRadius: u(19), background: tones.field, padding: `0 ${u(14)}`, gap: u(10) }}>
          {host && <Glyph icon={IconAdjustmentsHorizontal} size={17} {...icon} />}
          <span className="flex-1 min-w-0 truncate" style={text}>
            {host}
            <span style={{ opacity: 0.6 }}>{path}</span>
          </span>
          {host && <Glyph icon={IconStar} size={18} {...icon} />}
        </span>
        <Glyph icon={IconDotsVertical} size={21} stroke={2.2} {...icon} />
      </div>
    </div>
  )
}

type Props = {
  variantId: string
  options: WindowOptions
  url: string
  radius: number | string
  shadow: string
  /** Pixels of a file it takes across. */
  pixels?: number
  children: ReactNode
}

export function BrowserFrame({ variantId, options, url, radius, shadow, pixels, children }: Props) {
  const { browser, dark } = browserStyle(variantId)
  const u: Unit = (px) => `${Math.round((px * options.scale * 1000) / REFERENCE_WIDTH) / 1000}cqw`
  // Measured before the scale, which `u` already applies.
  const height = browserBar(variantId, 100) * REFERENCE_WIDTH
  const page = dark ? '#1c1c1e' : '#ffffff'
  const bar = { u, height, url, pixels: pixels && (pixels * options.scale) / REFERENCE_WIDTH }
  return (
    // The page colour also hides the hairlines that rounding opens between bars. It stops short of the
    // edges: under a turned window it would show as a dashed line around dark pages.
    <div className="relative overflow-clip leading-[0] text-left" style={{ borderRadius: radius, boxShadow: shadow, background: `linear-gradient(${page}, ${page}) center / calc(100% - ${u(4)}) calc(100% - ${u(4)}) no-repeat` }}>
      {browser === 'safari' && <SafariBar {...bar} tones={TONES.safari[dark ? 'dark' : 'light']} />}
      {browser === 'chrome' && <ChromeBar {...bar} tones={TONES.chrome[dark ? 'dark' : 'light']} />}
      <div className="relative" style={{ aspectRatio: windowRatio(options.ratio) ?? undefined }}>
        {children}
      </div>
      {/* Edge of the window: dark ones catch the light, pale ones cast a line. */}
      {browser !== 'arc' && <span className="absolute inset-0 pointer-events-none" style={{ borderRadius: 'inherit', boxShadow: `inset 0 0 0 ${u(1)} ${dark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(0, 0, 0, 0.1)'}` }} />}
    </div>
  )
}
