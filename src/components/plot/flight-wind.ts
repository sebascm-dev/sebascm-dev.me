import * as THREE from 'three'
import { RIVER_PIXEL } from '@/components/ui/river-geometry'
import { windClock } from '@/components/ui/wind-clock'
import { frontAt, MAX_GUSTS, WIND_GLSL } from '@/components/ui/wind'
import { HOME_Y, type Pose } from './flight-path'

/** Hace coincidir el origen de la brisa con el lugar del que sale la portada. */
export function flightWindOrigin(href?: string) {
  const hero = document.getElementById('hero')
  if (!href || !hero) return new THREE.Vector2(0, -HOME_Y)
  const bounds = hero.getBoundingClientRect()
  for (const link of hero.querySelectorAll(`[data-plot-link="${CSS.escape(href)}"]`)) {
    const spot = (link.querySelector('img') ?? link).getBoundingClientRect()
    if (!spot.width || !spot.height) continue
    return new THREE.Vector2(
      (spot.left + spot.width / 2 - bounds.left) / RIVER_PIXEL,
      (spot.top + spot.height / 2 - bounds.top) / RIVER_PIXEL - HOME_Y,
    )
  }
  return new THREE.Vector2(0, -HOME_Y)
}

export function createFlightWind(origin = new THREE.Vector2(0, -HOME_Y)) {
  const time = { value: 0 }
  const gusts = { value: new Float32Array(MAX_GUSTS * 8) }
  const world = { value: origin }

  function adorn(material: THREE.MeshLambertMaterial) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = time
      shader.uniforms.uGusts = gusts
      shader.uniforms.uWindOrigin = world
      shader.vertexShader = /* glsl */ `
#ifdef USE_INSTANCING
attribute vec4 plantWind;
uniform float uTime;
uniform vec4 uGusts[${MAX_GUSTS * 2}];
uniform vec2 uWindOrigin;
${WIND_GLSL}
#endif
${shader.vertexShader}`.replace('#include <begin_vertex>', /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
if (plantWind.w > 0.0) {
  vec3 plantPoint = (instanceMatrix * vec4(position, 1.0)).xyz;
  float height = max(0.0, plantPoint.y - plantWind.z);
  vec2 root = plantWind.xy + uWindOrigin;
  float own = fract(dot(plantWind.xy, vec2(0.134, 0.371)));
  float bend = windAt(root, own) * height * plantWind.w;
  vec3 shift = vec3(WIND.x * bend, -abs(bend) * 0.08, WIND.y * bend);
  mat3 basis = mat3(instanceMatrix);
  // Las matrices de instancia son rotación y escala. Pasamos la ráfaga al espacio de la malla.
  transformed += vec3(
    dot(basis[0], shift) / max(0.0001, dot(basis[0], basis[0])),
    dot(basis[1], shift) / max(0.0001, dot(basis[1], basis[1])),
    dot(basis[2], shift) / max(0.0001, dot(basis[2], basis[2]))
  );
}
#endif
`)
    }
    material.customProgramCacheKey = () => 'flight-wind-v1'
  }

  function update(at: Pose, size: { width: number; height: number; px: number }, now: number) {
    time.value = now / 1000
    const scale = 1 / (size.px * at.zoom)
    const width = size.width * scale
    const height = size.height * scale
    const reading = windClock.advance({
      left: (origin.x + at.x - width * at.ax) * RIVER_PIXEL,
      top: (origin.y + at.y - height * at.ay) * RIVER_PIXEL,
      width: width * RIVER_PIXEL,
      height: height * RIVER_PIXEL,
    }, time.value, false)
    gusts.value.fill(0)
    reading.forEach((gust, i) => gusts.value.set([
      frontAt(gust, time.value) / RIVER_PIXEL, gust.from / RIVER_PIXEL,
      gust.to / RIVER_PIXEL, gust.speed / RIVER_PIXEL,
      gust.lane / RIVER_PIXEL, gust.half / RIVER_PIXEL, gust.strength, gust.seed,
    ], i * 8))
    return reading.length > 0
  }

  return { adorn, update }
}
