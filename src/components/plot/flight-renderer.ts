import * as THREE from 'three'
import type { GroveTheme } from '@/lib/project-plot'
import { createFlightFauna, type FlightGuide } from './flight-fauna'
import { buildValley } from './flight-models'
import { createFlightWind, flightWindOrigin } from './flight-wind'
import { makeSign } from './flight-supports'
import { HOME_Y, type Pose, type Shot } from './flight-path'

interface Size {
  width: number
  height: number
  px: number
  signWidth: number
}
export function createFlightRenderer(canvas: HTMLCanvasElement, theme: GroveTheme, shots: Shot[], end: number, lost: () => void, href?: string) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'low-power' })
  renderer.setClearColor(0x243b36)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(1 / 3)), 1, 0.3, 11000)
  camera.matrixAutoUpdate = false
  const transform = new THREE.Matrix4()
  const operation = new THREE.Matrix4()
  // CSS has Y down and Z up. The models have Y up and Z along the valley.
  const axes = new THREE.Matrix4().set(
    1, 0, 0, 0,
    0, 0, 1, 0,
    0, 1, 0, 0,
    0, 0, 0, 1,
  )
  const screen = new THREE.Matrix4().makeScale(1, -1, 1)
  const fill = new THREE.HemisphereLight(0xffefd7, 0x476953, 2.15)
  const sun = new THREE.DirectionalLight(0xffe6be, 2.05)
  sun.position.set(-340, 580, -230)
  scene.add(fill, sun)
  const narrow = matchMedia('(pointer: coarse)').matches
  const mist = narrow ? new THREE.FogExp2(0x667f71, 0.00026) : undefined
  if (mist) scene.fog = mist
  const dayHaze = new THREE.Color(0x667f71)
  const nightHaze = new THREE.Color(0x172b32)
  const wind = createFlightWind(flightWindOrigin(href))
  const valley = buildValley(scene, theme, shots, end, narrow, wind)
  const surfaceHeight = theme === 'blanket' ? 2 : theme === 'raft' ? 8 : 9
  const sign = makeSign(surfaceHeight)
  sign.position.set(0, 0, HOME_Y + 97)
  scene.add(sign)

  const fauna = createFlightFauna(scene, theme)
  // Las matrices del terreno se calculan al crear cada tramo.
  scene.updateMatrixWorld(true)
  scene.matrixWorldAutoUpdate = false

  const clip = new THREE.Matrix4()
  const point = new THREE.Vector4()
  let size: Size | undefined
  let lastPose: Pose | undefined
  let gusting = false
  let disposed = false
  let quality = 0
  let slowFrames = 0
  let quickFrames = 0
  let lastChange = 0
  const scales = [1, 0.86, 0.74]
  const pixelBudget = narrow ? 240000 : 1050000

  function resizeBuffer({ width, height }: Size) {
    const native = Math.min(window.devicePixelRatio || 1, Math.sqrt(pixelBudget / (width * height)), narrow ? 1 : 1.25)
    renderer.setDrawingBufferSize(width, height, native * scales[quality])
  }

  function adjustQuality(frameTime: number, now: number) {
    if (!size || !frameTime) return
    slowFrames = frameTime > 28 ? slowFrames + 1 : Math.max(0, slowFrames - 1)
    quickFrames = frameTime < 19 ? quickFrames + 1 : 0
    const down = slowFrames >= 5 && quality < scales.length - 1 && now - lastChange > 520
    const up = quickFrames >= 48 && quality > 0 && now - lastChange > 2000
    if (!down && !up) return

    quality += down ? 1 : -1
    lastChange = now
    slowFrames = quickFrames = 0
    resizeBuffer(size)
  }
  const onLost = (event: Event) => {
    event.preventDefault()
    lost()
  }
  canvas.addEventListener('webglcontextlost', onLost)

  function resize(next: Size) {
    if (disposed || !next.width || !next.height || !next.px) return
    if (!size || size.width !== next.width || size.height !== next.height) {
      resizeBuffer(next)
      camera.aspect = next.width / next.height
      camera.updateProjectionMatrix()
    }
    sign.scale.x = next.signWidth || 165
    sign.updateMatrixWorld(true)
    size = next
  }

  function render(at: Pose, guide: FlightGuide, frameTime: number, now: number) {
    if (disposed || !size) return false
    adjustQuality(frameTime, now)
    const { width, height, px } = size
    const depth = 1.5 * height / px
    const shiftX = (at.ax - 0.5) * width / (at.zoom * px)
    const shiftY = (at.ay - 0.5) * height / (at.zoom * px)
    transform.makeTranslation(0, 0, -depth)
      .multiply(screen)
      .multiply(operation.makeTranslation(shiftX, shiftY, depth * (1 - 1 / at.zoom)))
      .multiply(operation.makeRotationX(THREE.MathUtils.degToRad(at.pitch)))
      .multiply(operation.makeRotationZ(THREE.MathUtils.degToRad(at.roll)))
      .multiply(operation.makeTranslation(-at.x, -at.y, 0))
      .multiply(axes)
    clip.multiplyMatrices(camera.projectionMatrix, transform)
    camera.matrix.copy(transform).invert()
    camera.matrixWorldNeedsUpdate = true
    valley.show(at.y)

    if (mist) {
      mist.density = 0.00024 + at.pitch * 0.000012
      mist.color.copy(dayHaze).lerp(nightHaze, guide.night)
      fill.intensity = 2.15 * (1 - 0.35 * guide.night)
      sun.intensity = 2.05 * (1 - 0.71 * guide.night)
    }
    fauna.update(at, guide)
    lastPose = at
    gusting = wind.update(at, size, now)
    renderer.render(scene, camera)
    return true
  }

  // Project the midpoints of the print. A 2D matrix keeps HTML aligned on WebKit
  // even when its compositor flattens a CSS 3D transform inside the sticky stage.
  function projectPrint(x: number, y: number, width: number, height: number) {
    if (!size) return ''
    const view = size
    const screenPoint = (px: number, py: number) => {
      point.set(px, surfaceHeight, py, 1).applyMatrix4(clip)
      if (point.w < 18) return [NaN, NaN]
      return [point.x * view.width / (2 * point.w), -point.y * view.height / (2 * point.w)]
    }
    const midX = x + width / 2
    const midY = y + height / 2
    const [centerX, centerY] = screenPoint(midX, midY)
    const [leftX, leftY] = screenPoint(x, midY)
    const [rightX, rightY] = screenPoint(x + width, midY)
    const [topX, topY] = screenPoint(midX, y)
    const [bottomX, bottomY] = screenPoint(midX, y + height)
    const values = [
      (rightX - leftX) / (width * view.px), (rightY - leftY) / (width * view.px),
      (bottomX - topX) / (height * view.px), (bottomY - topY) / (height * view.px),
      centerX - (rightX - leftX + bottomX - topX) / 2,
      centerY - (rightY - leftY + bottomY - topY) / 2,
    ]
    return values.every(Number.isFinite) ? `matrix(${values.join(', ')})` : 'translateX(-200vw)'
  }

  function animateWind(now: number) {
    if (disposed || !size || !lastPose) return
    gusting = wind.update(lastPose, size, now)
    renderer.render(scene, camera)
  }

  function windDelay() {
    if (narrow) return quality > 0 ? 112 : gusting ? 63 : 92
    return gusting ? 37 : 68
  }

  function dispose() {
    if (disposed) return
    disposed = true
    canvas.removeEventListener('webglcontextlost', onLost)
    fauna.dispose()
    valley.dispose()
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      geometries.add(object.geometry)
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material)
      if (object instanceof THREE.InstancedMesh) object.dispose()
    })
    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
  }

  return { resize, render, projectPrint, animateWind, windDelay, dispose }
}
