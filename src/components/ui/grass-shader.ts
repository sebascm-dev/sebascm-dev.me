// Shader de las briznas. El de vértices dobla cada una según el viento que hace en su raíz; el de
// fragmentos le da el color del suelo en el que nace, más claro cuanto más arriba y cuanto más tumbada.

import { REST_SCALE } from './grass'
import { MAX_GUSTS, WIND_GLSL } from './wind'

/** La misma luz que `sceneFilter()` da en CSS: brillo, saturación y giro de tono (radianes) */
export const SCENE_LIGHT_GLSL = `
vec3 sceneLight(vec3 color, vec3 light) {
  color *= light.x;
  float gray = dot(color, vec3(0.213, 0.715, 0.072));
  color = mix(vec3(gray), color, light.y);
  vec3 shift = vec3(
    dot(color, vec3(-0.213, -0.715, 0.928)),
    dot(color, vec3(0.143, 0.140, -0.283)),
    dot(color, vec3(-0.787, 0.715, 0.072))
  );
  return clamp(vec3(gray) + (color - gray) * cos(light.z) + shift * sin(light.z), 0.0, 1.0);
}
`

export const GRASS_VERTEX_SHADER = `
precision highp float;
attribute vec2 aRoot;
attribute vec2 aRest;
attribute vec4 aTraits;  // altura, brillo, azar, cesión

uniform vec2 uCanvas;
uniform vec2 uOrigin;
uniform vec2 uSize;
uniform float uTime;
uniform float uGrow;
uniform vec4 uGusts[${MAX_GUSTS * 2}];

varying vec2 vSoil;
varying float vShade;

${WIND_GLSL}

void main() {
  vec2 root = uOrigin + aRoot;
  vec2 rest = aRest / ${REST_SCALE.toFixed(1)};
  float reach = length(rest);
  float wind = windAt(root, aTraits.z) * aTraits.w;
  float bow = clamp(wind, 0.0, 1.0);

  // Tumbada, se estira a favor del viento, cada una un poco a su aire, y la base cede menos que la punta
  float stray = (aTraits.z - 0.5) * 0.9 + sin(uTime * 13.0 + aTraits.z * 50.0) * 0.12;
  vec2 along = WIND * cos(stray) + vec2(-WIND.y, WIND.x) * sin(stray);
  vec2 swept = along * reach * 1.6;
  vec2 tip = mix(rest, swept, bow) + WIND * min(wind, 0.0) * reach * 0.9;
  vec2 middle = mix(rest * 0.5, along * reach * 0.6 + rest * 0.22, bow * bow);
  vec2 offset = aTraits.x < 0.25 ? vec2(0.0) : aTraits.x < 0.75 ? middle : tip;

  // La luz entra por arriba a la izquierda; al tumbarse, la brizna enseña el envés, más claro
  float facing = dot(rest / max(reach, 0.01), vec2(-0.707, -0.707));
  float standing = mix(0.18, 0.56, smoothstep(-0.35, 0.5, facing));
  float height = aTraits.x * (1.5 - 0.5 * aTraits.x);
  vShade = aTraits.y * height * mix(standing, 1.05, smoothstep(0.1, 0.95, wind)) - (1.0 - height) * 0.24;
  vSoil = (aRoot + 0.5) / uSize;

  vec2 at = floor(root + offset * uGrow + 0.5) + 0.5;
  gl_Position = vec4(at.x / uCanvas.x * 2.0 - 1.0, 1.0 - at.y / uCanvas.y * 2.0, 0.0, 1.0);
}
`

export const GRASS_FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uPaint;
uniform vec3 uTip;
uniform float uLift;
uniform vec3 uLight;
varying vec2 vSoil;
varying float vShade;

${SCENE_LIGHT_GLSL}

void main() {
  vec4 soil = texture2D(uPaint, vSoil);
  if (soil.a < 0.5) discard;
  // En escalones: pocos tonos, como el resto del dibujo
  float shade = floor(vShade * 5.0 + 0.5) / 5.0;
  vec3 color = shade < 0.0 ? soil.rgb * (1.0 + shade) : mix(soil.rgb, soil.rgb * uLift + uTip * soil.g, shade);
  gl_FragColor = vec4(sceneLight(color, uLight), 1.0);
}
`
