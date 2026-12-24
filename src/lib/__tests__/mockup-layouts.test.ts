import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MOCKUP_STATE,
  DEVICE_COMBOS,
  EMPTY_MEDIA,
  MAX_SLOTS,
  SAFE_BOX,
  applyCombo,
  arrange,
  arrangementsFor,
  comboSlide,
  createSlide,
  currentArrangement,
  deviceForSlot,
  familyOf,
  findDevice,
  groupPatch,
  isCombo,
  layoutsFor,
  lonePatch,
  mockupAspect,
  placeDevices,
  removeDevice,
  restsOnEdge,
  setSlotDevice,
  slideFamilies,
  type DeviceCount,
  type DeviceKind,
  type Family,
  type Group,
  type MockupState,
  type Subject,
} from '../mockup'

const FAMILIES: Family[] = ['capture', 'resting', 'window', 'phone', 'tablet', 'wide', 'laptop', 'desktop', 'watch']
const PHONE = { deviceId: 'iphone-18-pro', variantId: 'black' }
const TABLET = { deviceId: 'ipad-pro-11', variantId: 'silver' }
const WATCH = { deviceId: 'watch-ultra', variantId: 'natural' }

const withDevices = (...devices: { deviceId: string; variantId: string; landscape?: boolean }[]): MockupState => ({
  ...DEFAULT_MOCKUP_STATE,
  ...devices[0],
  slotDevices: devices,
  count: devices.length as DeviceCount,
})

/** A device of each kind, with the shape it really has. */
const subject = (kind: DeviceKind, aspect: number): Subject => ({ kind, aspect })
const SUBJECTS: Partial<Record<Family, Subject>> = {
  capture: subject('screenshot', 16 / 10),
  window: subject('browser', 1.4),
  phone: subject('phone', 0.48),
  tablet: subject('tablet', 0.7),
  wide: subject('tablet', 1.43),
  laptop: subject('laptop', 1.67),
  desktop: subject('desktop', 1.19),
  watch: subject('watch', 0.56),
}

/** Edges of a group as drawn, turns around X and Y included, perspective left out. */
function edges(group: Group, subjects: Subject[]) {
  const rad = (d: number) => (d * Math.PI) / 180
  const boxes = group.devices.map((d, i) => {
    const w = d.width * Math.cos(rad(d.rotateY))
    const h = (d.width / subjects[i].aspect) * Math.cos(rad(d.rotateX))
    const [cos, sin] = [Math.abs(Math.cos(rad(d.rotateZ))), Math.abs(Math.sin(rad(d.rotateZ)))]
    return { x: d.x, y: d.y, w: (w * cos + h * sin) / 2, h: (w * sin + h * cos) / 2 }
  })
  return {
    left: Math.min(...boxes.map((b) => b.x - b.w)),
    right: Math.max(...boxes.map((b) => b.x + b.w)),
    top: Math.min(...boxes.map((b) => b.y - b.h)),
    bottom: Math.max(...boxes.map((b) => b.y + b.h)),
  }
}

describe('placements of a lone device', () => {
  it('starts every family centred and straight, with ids of its own', () => {
    for (const family of FAMILIES) {
      const layouts = layoutsFor(family)
      expect(layouts[0], family).toMatchObject({ offsetX: 0, offsetY: 0, rotateX: 0, rotateY: 0, rotateZ: 0 })
      expect(new Set(layouts.map((l) => l.id)).size, family).toBe(layouts.length)
    }
  })

  it('frames devices on their side as wide ones', () => {
    expect(familyOf('tablet')).toBe('tablet')
    expect(familyOf('tablet', true)).toBe('wide')
    expect(familyOf('phone', true)).toBe('wide')
    expect(familyOf('fold')).toBe('phone')
    // Neither a laptop nor a watch can be turned.
    expect(familyOf('laptop', true)).toBe('laptop')
  })

  it('places a mockup nobody has moved where its new device starts', () => {
    const phone = setSlotDevice(DEFAULT_MOCKUP_STATE, 0, PHONE)
    expect(phone.zoom).toBe(100)
    expect(setSlotDevice(phone, 0, WATCH).zoom).toBe(layoutsFor('watch')[0].zoom)
    // From one of the offered placements too, but never from a hand-made one.
    const lower = { ...phone, ...lonePatch(layoutsFor('phone')[3]) }
    expect(setSlotDevice(lower, 0, WATCH)).toMatchObject({ zoom: 50, offsetY: 0 })
    expect(setSlotDevice({ ...phone, zoom: 133 }, 0, WATCH).zoom).toBe(133)
    expect(setSlotDevice(phone, 0, { ...PHONE, deviceId: 'iphone-17-pro' }).zoom).toBe(100)
  })
})

describe('compositions of several devices', () => {
  const CANVASES = [16 / 9, 4 / 3, 1, 9 / 16, 3]

  it('offers something for any devices and number', () => {
    for (const family of FAMILIES) {
      for (const count of [2, 3, 4]) {
        const list = arrangementsFor(Array.from({ length: count }, () => family))
        expect(list.length, `${family} × ${count}`).toBeGreaterThan(0)
        expect(new Set(list.map((a) => a.id)).size).toBe(list.length)
        for (const a of list) {
          if (a.type !== 'row') continue
          expect(a.seats).toHaveLength(count)
          expect(a.gaps).toHaveLength(count - 1)
        }
      }
    }
    expect(arrangementsFor(['phone'])).toEqual([])
  })

  it('fills the safe box of any canvas without leaving it, centred', () => {
    for (const [family, one] of Object.entries(SUBJECTS) as [Family, Subject][]) {
      for (const count of [2, 3, 4]) {
        const subjects = Array.from({ length: count }, () => one)
        for (const arrangement of arrangementsFor(subjects.map(() => family))) {
          for (const canvas of CANVASES) {
            const group = arrange(arrangement, subjects, canvas)
            const at = `${arrangement.id} en ${canvas.toFixed(2)}`
            const box = edges(group, subjects)
            expect(Math.max(group.width / SAFE_BOX.width, (group.height * canvas) / SAFE_BOX.height), at).toBeCloseTo(1, 2)
            expect(box.right - box.left, at).toBeCloseTo(group.width, 0)
            expect(box.left + box.right, at).toBeCloseTo(0, 0)
            expect(box.top + box.bottom, at).toBeCloseTo(0, 0)
          }
        }
      }
    }
  })

  it('keeps the chosen one while it suits the devices, and gives way to the first otherwise', () => {
    const phones = { ...withDevices(PHONE, PHONE), arrangementId: 'phone-lean' }
    expect(currentArrangement(phones)?.id).toBe('phone-lean')
    expect(currentArrangement({ ...phones, count: 3 })?.id).toBe('phone-trio')
    expect(currentArrangement({ ...withDevices(PHONE, WATCH), arrangementId: 'phone-lean' })?.id).toBe('mix-stacked')
    // The one of a document saved before compositions depended on the device.
    expect(currentArrangement({ ...phones, arrangementId: 'duo-row' })?.id).toBe('phone-pair')
    expect(currentArrangement(DEFAULT_MOCKUP_STATE)).toBeNull()
  })

  it('separates phones by the space measured in shots.so', () => {
    const [first, second] = placeDevices({ ...withDevices(PHONE, PHONE), arrangementId: 'phone-pair' }, []).devices
    expect(first.width).toBe(second.width)
    expect((second.x - first.x) / first.width).toBeCloseTo(1.6, 2)
  })
})

describe('devices of several kinds', () => {
  const [laptop, tablet, phone] = [SUBJECTS.laptop!, SUBJECTS.tablet!, SUBJECTS.phone!]
  const stacked = arrangementsFor(['laptop', 'tablet', 'phone'])[0]
  const height = (group: Group, subjects: Subject[], i: number) => group.devices[i].width / subjects[i].aspect

  it('stands them all on one line, each on the edge of the one behind it', () => {
    const subjects = [tablet, phone]
    const group = arrange(stacked, subjects, 4 / 3)
    const [back, front] = group.devices
    expect(back.y + height(group, subjects, 0) / 2).toBeCloseTo(front.y + height(group, subjects, 1) / 2, 1)
    expect(front.x).toBeCloseTo(back.x + back.width / 2, 1)
    expect(front.z).toBeGreaterThan(back.z)
  })

  it('keeps their real sizes next to each other', () => {
    const subjects = [SUBJECTS.desktop!, laptop, tablet, phone]
    const group = arrange(stacked, subjects, 4 / 3)
    const tall = subjects.map((_, i) => height(group, subjects, i))
    expect(tall[1] / tall[0]).toBeCloseTo(0.47, 2)
    expect(tall[3] / tall[0]).toBeCloseTo(0.32, 2)
    // Lying down, a tablet is as wide as it was tall.
    const wide = arrange(stacked, [laptop, SUBJECTS.wide!], 4 / 3)
    const upright = arrange(stacked, [laptop, tablet], 4 / 3)
    expect(wide.devices[1].width / wide.devices[0].width).toBeCloseTo(upright.devices[1].width / tablet.aspect / upright.devices[0].width, 2)
  })

  it('goes from the largest to the smallest whatever the order of the slots', () => {
    const group = arrange(stacked, [phone, laptop], 4 / 3)
    expect(group.devices[0].x).toBeGreaterThan(group.devices[1].x)
    expect(group.devices[0].z).toBeGreaterThan(group.devices[1].z)
  })
})

describe('pages on the edge of the canvas', () => {
  const page = { deviceId: 'minimal-desktop', variantId: 'default' }

  it('rests one page or two, but not next to other devices', () => {
    expect(slideFamilies(withDevices(page, page))).toEqual(['resting', 'resting'])
    expect(slideFamilies(withDevices(page, page, page))).toEqual(['capture', 'capture', 'capture'])
    expect(slideFamilies(withDevices(page, PHONE))).toEqual(['capture', 'phone'])
    expect(restsOnEdge(withDevices(page, PHONE))).toBe(false)
  })

  it('keeps the width of the page whatever its length', () => {
    const state = withDevices(page, page)
    expect(placeDevices(state, [0.2, 0.2]).devices.map((d) => d.width)).toEqual(placeDevices(state, [2, 2]).devices.map((d) => d.width))
  })
})

describe('devices on their side', () => {
  it('swaps the sides of the frame', () => {
    const device = findDevice(TABLET.deviceId)
    expect(mockupAspect(device, null, { scale: 100, ratio: 'auto', landscape: true })).toBeCloseTo(1 / mockupAspect(device, null), 10)
  })

  it('turns only phones and tablets', () => {
    expect(setSlotDevice(DEFAULT_MOCKUP_STATE, 0, { ...TABLET, landscape: true }).landscape).toBe(true)
    expect(setSlotDevice(DEFAULT_MOCKUP_STATE, 0, { ...WATCH, landscape: true }).landscape).toBe(false)
    const turned = setSlotDevice(DEFAULT_MOCKUP_STATE, 0, { ...TABLET, landscape: true })
    expect(setSlotDevice(turned, 0, { deviceId: 'macbook-pro-14', variantId: 'black', landscape: turned.landscape }).landscape).toBe(false)
  })

  it('turns one device of a group and leaves the rest', () => {
    const state = setSlotDevice(withDevices(TABLET, TABLET), 1, { ...TABLET, landscape: true })
    expect(slideFamilies(state)).toEqual(['tablet', 'wide'])
  })
})

describe('combos', () => {
  const shot = (image: string) => ({ ...EMPTY_MEDIA, image, thumb: image, aspect: 1 })
  const combo = (id: string) => DEVICE_COMBOS.find((c) => c.id === id)!

  it('is built with devices that exist, at their real size', () => {
    for (const { id, devices } of DEVICE_COMBOS) {
      for (const { deviceId, variantId } of devices) {
        expect(findDevice(deviceId).id).toBe(deviceId)
        expect(findDevice(deviceId).variants.map((v) => v.id)).toContain(variantId)
      }
      const state = applyCombo(DEFAULT_MOCKUP_STATE, { devices })
      expect(state.count, id).toBe(devices.length)
      expect(currentArrangement(state)?.id, id).toBe('mix-stacked')
    }
    expect(Math.max(...DEVICE_COMBOS.map((c) => c.devices.length))).toBe(MAX_SLOTS)
  })

  it('keeps the device the slide had, with its screenshot, in the seat of its kind', () => {
    const own = { deviceId: 'iphone-17-pro', variantId: 'orange' }
    const slide = createSlide({ ...DEFAULT_MOCKUP_STATE, ...own })
    slide.media = [shot('a'), EMPTY_MEDIA, EMPTY_MEDIA, EMPTY_MEDIA]
    const next = comboSlide(slide, combo('laptop-tablet-phone'))
    expect(deviceForSlot(next.state, 2)).toMatchObject(own)
    expect(next.media.map((m) => m.image)).toEqual([null, null, 'a', null])
    expect(next.paletteSlot).toBe(2)
    expect(isCombo(next.state, combo('laptop-tablet-phone'))).toBe(true)
    expect(isCombo(next.state, combo('laptop-phone'))).toBe(false)
  })

  it('gives the screenshots without a device to the first free seats', () => {
    const slide = createSlide()
    slide.media = [shot('a'), EMPTY_MEDIA, EMPTY_MEDIA, EMPTY_MEDIA]
    expect(comboSlide(slide, combo('desktop-laptop')).media.map((m) => m.image)).toEqual(['a', null, null, null])
  })

  it('takes a device out together with its screenshot', () => {
    const slide = createSlide(applyCombo(DEFAULT_MOCKUP_STATE, combo('tablet-phone-watch')))
    slide.media = [shot('a'), shot('b'), shot('c'), EMPTY_MEDIA]
    const two = removeDevice(slide, 0)
    expect(two.state.count).toBe(2)
    expect(two.state.deviceId).toBe('iphone-18-pro')
    expect(two.media.map((m) => m.image)).toEqual(['b', 'c', null, null])
    const one = removeDevice(two, 0)
    expect(one.state).toMatchObject({ count: 1, deviceId: 'watch-ultra', slotDevices: [], zoom: layoutsFor('watch')[0].zoom })
  })

  it('centres and straightens whatever is chosen', () => {
    const moved: MockupState = { ...DEFAULT_MOCKUP_STATE, zoom: 180, rotateX: 20, hideMockup: true }
    expect({ ...moved, ...groupPatch(2, 'duo-row') }).toMatchObject({ zoom: 100, rotateX: 0, hideMockup: false, count: 2 })
  })
})
