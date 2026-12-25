// Fragment programs of the painted backgrounds, one per kind of picture.
// Every one defines `vec3 paint(vec2 q, float px)`:
//   q   point of the canvas, y downwards, centred, short side of length 1
//   px  size of an output pixel in that same unit, to soften hard edges
// and returns an OKLab colour. Nothing is measured in output pixels, so a
// thumbnail and a 6K export are the same picture. Those that move go by the
// time of the slide, and at its second 0 they are as when it stands still.

import { VFX_PROGRAMS, type PaintProgram, type VfxProgram } from '@/lib/mockup'
import { SHADE_SOURCE, effectSource } from './overlayShaders'

export type Program = PaintProgram | VfxProgram | 'shade'

const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uSize;
uniform float uPixel;
uniform vec3 uColors[8];
uniform int uCount;
uniform float uParams[40];
uniform float uSeed;
uniform float uGrain;
uniform float uTime;
uniform bool uMirrored;
out vec4 fragment;

const float PI = 3.14159265359;

uint scramble(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float hash(ivec2 p) { return float(scramble(scramble(uint(p.x)) + uint(p.y))) / 4294967295.0; }
vec2 hash2(ivec2 p) {
  uint h = scramble(scramble(uint(p.x)) + uint(p.y));
  return vec2(float(h & 65535u), float(h >> 16u)) / 65535.0;
}

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

/** What the hills of the noise have turned, for them to change into others. */
float turned = 0.0;
float slope(ivec2 cell, vec2 d) {
  float a = hash(cell) * 2.0 * PI + turned;
  return dot(vec2(cos(a), sin(a)), d);
}
/** Gradient noise, about -0.7 to 0.7. */
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  ivec2 c = ivec2(i);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(slope(c, f), slope(c + ivec2(1, 0), f - vec2(1, 0)), u.x),
    mix(slope(c + ivec2(0, 1), f - vec2(0, 1)), slope(c + ivec2(1, 1), f - vec2(1, 1)), u.x),
    u.y);
}
float fbm(vec2 p, int octaves) {
  float sum = 0.0, amp = 0.62;
  for (int i = 0; i < octaves; i++) {
    sum += amp * noise(p);
    p = rot(0.7) * p * 2.03 + 11.7;
    amp *= 0.5;
  }
  return sum;
}

/** Where something that goes to and fro is, 0 to 1. It leaves from h, and half of them the other way. */
vec2 stray(vec2 h, float pace) {
  return 0.5 + 0.5 * sin(asin(clamp(2.0 * h - 1.0, -1.0, 1.0)) + uTime * pace * (0.7 + 0.6 * h.yx) * (step(0.5, fract(h.yx * 97.0)) * 2.0 - 1.0));
}

vec3 color(int i) { return uColors[clamp(i, 0, uCount - 1)]; }

/** Even ramp through every colour, 0 to 1. */
vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * float(uCount - 1);
  int i = int(min(floor(x), float(uCount - 2)));
  float f = x - float(i);
  return mix(color(i), color(i + 1), f * f * (3.0 - 2.0 * f));
}

/** Side of a square of the canvas: whole units, so its edges stay crisp. */
float square(float size, float px, float least) {
  float unit = 1.0 / min(uSize.x, uSize.y);
  return max(max(1.0, round(size / unit)) * unit, least * px);
}

vec2 canvasHalf() { return 0.5 * uSize / min(uSize.x, uSize.y); }

vec3 toSrgb(vec3 lab) {
  vec3 c = vec3(
    lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z,
    lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z,
    lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z);
  c = c * c * c;
  vec3 rgb = clamp(vec3(
    4.0767416621 * c.x - 3.3077115913 * c.y + 0.2309699292 * c.z,
    -1.2684380046 * c.x + 2.6097574011 * c.y - 0.3413193965 * c.z,
    -0.0041960863 * c.x - 0.7034186147 * c.y + 1.7076147010 * c.z), 0.0, 1.0);
  return mix(rgb * 12.92, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
}
`

const MAIN = `
void main() {
  float shortSide = min(uSize.x, uSize.y);
  vec2 at = gl_FragCoord.xy * uPixel;
  at.y = (uMirrored ? 2.0 : 1.0) * uSize.y - at.y;
  if (uMirrored) at = uSize - abs(uSize - at);
  vec2 q = (at - 0.5 * uSize) / shortSide;
  vec3 lab = paint(q, uPixel / shortSide);
  // Grain is measured on the canvas, never finer than an output pixel.
  float cell = max(shortSide / 1200.0, uPixel);
  float speck = hash(ivec2(at / cell) + ivec2(17, 91)) - 0.5;
  lab.x += speck * uGrain * 0.22;
  vec3 rgb = toSrgb(lab);
  // Half a level of noise hides the steps of an 8 bit gradient.
  rgb += (hash(ivec2(gl_FragCoord.xy)) - 0.5) / 255.0;
  fragment = vec4(rgb, 1.0);
}
`

const PROGRAMS: Record<PaintProgram, string> = {
  bands: `
vec3 paint(vec2 q, float px) {
  float a = uParams[0];
  vec2 dir = vec2(sin(a), cos(a));
  float s = dot(q, vec2(dir.y, -dir.x));
  float t = dot(q, dir) + uParams[1] * sin(s * uParams[2] + uParams[3]) + uParams[4] * s * s;
  t = t * (1.0 + uParams[7] * s) / uParams[5] + 0.5 + uParams[6];
  vec3 lab = color(0);
  for (int i = 1; i < uCount; i++) {
    lab = mix(lab, color(i), smoothstep(uParams[7 + i], uParams[8 + i], t));
  }
  return lab;
}`,

  glows: `
vec3 paint(vec2 q, float px) {
  vec2 full = 2.0 * canvasHalf();
  vec3 lab = color(0);
  for (int i = 1; i < uCount; i++) {
    int k = (i - 1) * 6;
    vec2 d = rot(uParams[k + 4]) * (q - vec2(uParams[k], uParams[k + 1]) * full) / (vec2(uParams[k + 2], uParams[k + 3]) * full);
    lab = mix(lab, color(i), clamp(uParams[k + 5] * exp(-2.2 * dot(d, d)), 0.0, 1.0));
  }
  return lab;
}`,

  mesh: `
vec3 paint(vec2 q, float px) {
  vec2 p = q / (2.0 * canvasHalf());
  p += 0.055 * vec2(sin(p.y * 6.0 + uSeed * 2.1), cos(p.x * 5.0 + uSeed * 1.3));
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < uCount; i++) {
    vec2 d = p - vec2(uParams[i * 3], uParams[i * 3 + 1]);
    float w = uParams[i * 3 + 2] / (pow(dot(d, d), 1.55) + 0.0035);
    sum += w * color(i);
    total += w;
  }
  return sum / total;
}`,

  // params: angle, sheets, warp, warp scale, falloff, shine
  fold: `
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.8;
  vec2 p = rot(uParams[0]) * q;
  float u = p.x * uParams[1] + uParams[2] * fbm(p * vec2(1.0, 0.7) * uParams[3] + uSeed * 7.3 - uTime * vec2(0.0, 0.12), 2) + uSeed * 0.37 - uTime * 0.07;
  float width = fwidth(u);
  float f = fract(u);
  float lit = 1.0 - pow(f, uParams[4]);
  // Each sheet starts lit, darkens, and the next one lies over its end.
  float under = smoothstep(0.82, 1.0, f);
  vec3 sheet = ramp(1.0 - lit);
  sheet.x -= 0.10 * under;
  sheet.x += uParams[5] * exp(-f * 14.0);
  vec3 before = ramp(1.0);
  before.x -= 0.10;
  return mix(before, sheet, smoothstep(0.0, 1.5 * width, f));
}`,

  // params: shape (0 wave, 1 corner, 2 ripple), scale, spread, softness
  grain: `
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.7;
  int shape = int(uParams[0]);
  float f;
  if (shape == 0) {
    f = 0.5 + uParams[1] * (q.y + 0.17 * sin(q.x * 3.1 + uSeed + 0.6 - uTime * 0.35) + 0.07 * sin(q.x * 6.7 - uSeed * 1.7 + uTime * 0.6) + 0.10 * noise(q * 1.7 + uSeed));
  } else if (shape == 1) {
    vec2 h = canvasHalf();
    vec2 d = abs(q - h * (vec2(0.82, -0.82) + vec2(-0.34, 0.22) * sin(uTime * vec2(0.52, 0.71)))) / (2.0 * h);
    f = 1.0 - uParams[1] * (1.0 - 0.14 * sin(uTime * 0.6)) * pow(pow(d.x, 2.6) + pow(d.y, 2.6), 1.0 / 2.6);
  } else {
    float r = length(q - vec2(-0.25, 0.35)) + 0.06 * noise(q * 2.2 + uSeed);
    f = 0.5 + 0.5 * sin(r * uParams[1] * 6.0 - 1.2 + uSeed - uTime * 1.1);
  }
  turned = 0.0;
  // The specks are drawn on the canvas, so they do not change with its size.
  float cell = square(1.0 / 720.0, px, 1.0);
  float speck = hash(ivec2(floor(q / cell)) + ivec2(9000));
  float clump = 0.5 + 0.7 * noise(q / cell * 0.32);
  f += (mix(speck, clump, 0.25) - 0.5) * uParams[2];
  float steps = float(uCount - 1);
  float x = clamp(f, 0.0, 1.0) * steps;
  float edge = smoothstep(0.5 - uParams[3], 0.5 + uParams[3], fract(x));
  return ramp((floor(x) + edge) / steps);
}`,

  // params: scale, warp, contrast, sheen
  ink: `
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.27;
  vec2 p = q * uParams[0] + uSeed * 5.1 - uTime * vec2(0.02, 0.05);
  vec2 a = vec2(fbm(p, 4), fbm(p + vec2(5.2, 1.3), 4));
  vec2 b = vec2(fbm(p + uParams[1] * a + vec2(1.7, 9.2), 4), fbm(p + uParams[1] * a + vec2(8.3, 2.8), 4));
  float f = fbm(p + uParams[1] * b, 5);
  float t = 0.5 + uParams[2] * f + 0.35 * (length(a) - 0.25);
  vec3 lab = ramp(t);
  lab.x += uParams[3] * pow(clamp(length(b) * 1.7, 0.0, 1.0), 3.0);
  return lab;
}`,

  // params: scale, folds, depth, shine, angle, contrast
  silk: `
float cloth(vec2 p) {
  for (int i = 1; i < 6; i++) {
    float k = float(i);
    p.x += uParams[1] / k * sin(k * 1.35 * p.y + uSeed * 1.1 + 0.4 * k + uTime * 0.55);
    p.y += uParams[1] / k * cos(k * 1.15 * p.x + uSeed * 1.7 + 0.9 * k - uTime * 0.4);
  }
  return 0.5 + 0.5 * sin(p.x + p.y + uTime * 0.3);
}
vec3 paint(vec2 q, float px) {
  vec2 p = rot(uParams[4]) * q * uParams[0];
  float e = 0.004 * uParams[0];
  float h = cloth(p);
  vec2 g = vec2(cloth(p + vec2(e, 0.0)) - h, cloth(p + vec2(0.0, e)) - h) / e * uParams[2];
  vec3 n = normalize(vec3(-g, 1.0));
  vec3 light = normalize(vec3(-0.45, -0.6, 0.75));
  float diffuse = dot(n, light);
  float shine = pow(max(dot(reflect(-light, n), vec3(0.0, 0.0, 1.0)), 0.0), 22.0);
  float t = 0.5 + (h - 0.5) * uParams[5];
  vec3 lab = ramp(t);
  lab.x *= 0.72 + 0.42 * diffuse;
  lab.x += uParams[3] * shine;
  return lab;
}`,

  // params: x and y of the light, reach, sharpness
  rays: `
float beam(float a, float k) { return noise(vec2(a * k, uSeed * 3.7 + k)) + 0.5; }
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.9;
  vec2 d = q - vec2(uParams[0], uParams[1]) * 2.0 * canvasHalf();
  float r = length(d);
  float a = atan(d.x, d.y);
  float rays = 0.45 * beam(a, 5.0) + 0.32 * beam(a, 13.0) + 0.23 * beam(a, 31.0);
  rays = pow(smoothstep(0.22, 0.86, rays), uParams[3]);
  float fall = exp(-r * r / (uParams[2] * uParams[2]));
  float core = exp(-r * r * 9.0 / (uParams[2] * uParams[2]));
  vec3 lab = mix(color(0), color(1), clamp(fall * (0.25 + 1.0 * rays), 0.0, 1.0));
  lab = mix(lab, color(2), clamp(rays * rays * fall * 1.1, 0.0, 1.0));
  return mix(lab, color(3), clamp(core * (0.35 + 0.65 * rays), 0.0, 1.0));
}`,

  // params: shape (0 swirl, 1 wave, 2 blobs), size of the dot, scale, contrast
  dither: `
float bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) {
    int x = (p.x >> i) & 1, y = (p.y >> i) & 1;
    v |= ((x ^ y) << (5 - 2 * i)) | (y << (4 - 2 * i));
  }
  return (float(v) + 0.5) / 64.0;
}
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.7;
  float cell = square(uParams[1] / 1000.0, px, 2.0);
  vec2 i = floor(q / cell);
  vec2 c = (i + 0.5) * cell;
  int shape = int(uParams[0]);
  float f;
  if (shape == 0) {
    vec2 d = c - vec2(0.12, -0.05);
    float r = length(d) + 0.0001;
    f = 0.5 + 0.5 * sin(3.0 * atan(d.y, d.x) + uParams[2] * log(r) * 2.4 + uSeed - uTime * 1.3) - 0.18 / (r * 9.0 + 1.0);
  } else if (shape == 1) {
    f = 0.5 + 0.5 * sin(c.y * uParams[2] + 1.6 * sin(c.x * 2.6 + uSeed + uTime * 0.8) + 1.2 * noise(c * 2.0 + uSeed) - uTime * 1.5);
    f = mix(f, 0.5 + c.y, 0.25);
  } else {
    f = 0.5 + 1.1 * fbm(c * uParams[2] * 0.4 + uSeed * 3.0, 3);
  }
  f = clamp(0.5 + (f - 0.5) * uParams[3], 0.0, 1.0);
  float x = f * float(uCount - 1);
  float base = floor(x);
  return color(int(base) + (fract(x) > bayer(ivec2(i) + 4096) ? 1 : 0));
}`,

  // params: scale, thinness, glow, strength
  web: `
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.28;
  vec2 p = q * uParams[0] + uSeed * 3.3;
  float line = 0.0, haze = 0.0, amp = 1.0;
  for (int i = 0; i < 5; i++) {
    vec2 w = p + 0.55 * vec2(noise(p * 0.8 + 3.1), noise(p * 0.8 - 7.7));
    float r = 1.0 - min(1.0, abs(noise(w)) * 2.1);
    line += amp * pow(r, uParams[1]);
    haze += amp * pow(r, 3.0);
    p = rot(1.1) * p * 1.62 + 4.7;
    amp *= 0.66;
  }
  float cloud = smoothstep(-0.45, 0.5, noise(q * 1.5 + uSeed));
  line *= mix(0.35, 1.25, cloud);
  vec3 lab = mix(color(0), color(1), clamp(haze * 0.36 * uParams[2] * cloud, 0.0, 1.0));
  lab = mix(lab, color(2), clamp(line * 0.75 * uParams[3], 0.0, 1.0));
  return mix(lab, color(3), clamp((line - 1.05) * uParams[3], 0.0, 1.0));
}`,

  // params: cells across the short side, gap, relief, roundness
  cells: `
/** Middle of a cell. */
vec2 seat(ivec2 c) { return 0.12 + 0.76 * stray(hash2(c), 0.55); }
vec3 paint(vec2 q, float px) {
  vec2 p = (q + 0.02 * vec2(noise(q * 5.0), noise(q * 5.0 + 8.0))) * uParams[0] + uSeed * 9.7;
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  float first = 9.0;
  vec2 near = vec2(0.0);
  ivec2 owner = ivec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = ivec2(x, y);
    vec2 d = vec2(c) + seat(i + c) - f;
    float l = dot(d, d);
    if (l < first) { first = l; near = d; owner = i + c; }
  }
  float edge = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 c = ivec2(floor(p + near)) - i + ivec2(x, y);
    vec2 d = vec2(c) + seat(i + c) - f;
    if (dot(d - near, d - near) > 0.0001) edge = min(edge, dot(0.5 * (near + d), normalize(d - near)));
  }
  float soft = uParams[0] * px * 1.5;
  float pick = hash(owner + ivec2(31, 57));
  int total = uCount - 1;
  vec3 lab = color(1 + int(min(pick * float(total), float(total) - 0.01)));
  lab.x += (hash(owner + ivec2(5, 3)) - 0.5) * 0.10;
  // A pillow: lit from the top left, darker near the edge.
  float bulge = smoothstep(0.0, uParams[3], edge);
  lab.x += uParams[2] * (0.5 * dot(normalize(near + 0.0001), vec2(0.6, 0.75)) * (1.0 - bulge) + 0.18 * bulge - 0.12);
  return mix(color(0), lab, smoothstep(uParams[1] - soft, uParams[1] + soft, edge));
}`,

  // params: scale, thinness, strength
  water: `
float ripple(vec2 p) {
  p += 0.35 * vec2(noise(p * 1.1), noise(p * 1.1 + 5.0)) + uTime * vec2(0.05, 0.03);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 d = vec2(x, y) + stray(hash2(i + ivec2(x, y)), 1.0) - f;
    float l = length(d);
    if (l < a) { b = a; a = l; } else if (l < b) b = l;
  }
  return 1.0 - clamp(b - a, 0.0, 1.0);
}
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.6;
  vec2 p = q * uParams[0] + uSeed * 4.1;
  float light = pow(ripple(p), uParams[1]) + 0.6 * pow(ripple(rot(0.8) * p * 1.5 + 13.0), uParams[1]);
  float depth = 0.5 + 0.8 * fbm(q * 1.4 + uSeed, 3);
  vec3 lab = mix(color(0), color(1), smoothstep(0.1, 0.9, depth));
  return mix(lab, color(2), clamp(light * uParams[2], 0.0, 1.0));
}`,

  // params: sheets, width, height, lean, opacity, corner
  panels: `
float card(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r;
}
vec3 paint(vec2 q, float px) {
  vec2 h = canvasHalf();
  vec3 lab = mix(color(0), color(1), smoothstep(-0.9, 0.9, (q.x - q.y) / (h.x + h.y) * 2.0));
  int total = int(uParams[0]);
  float gap = 1.0 / float(total - 1);
  // Glass sheets standing in a row, seen from one side: the nearest one last.
  // The row comes closer, and while its head goes away another one joins it.
  float steps = uTime * 0.22;
  for (int i = -1; i < total; i++) {
    float t = (float(i) + fract(steps)) * gap;
    float there = smoothstep(-gap, 0.0, t) * (1.0 - smoothstep(1.0, 1.0 + gap, t));
    if (there <= 0.0) continue;
    /** The sheet itself, wherever it has got to. */
    float own = float(i) - floor(steps);
    float near = mix(0.72, 1.22, t);
    vec2 at = mix(vec2(-0.62, -0.30), vec2(0.60, 0.26), t) * vec2(h.x / 0.6667, 1.0) + 0.02 * vec2(sin(uSeed + own * 2.0), cos(uSeed + own));
    vec2 p = (q - at) / near;
    p.y += uParams[3] * p.x;
    float d = card(p, vec2(uParams[1], uParams[2]), uParams[5]);
    float soft = 1.2 * px / near;
    float inside = smoothstep(soft, -soft, d);
    // The sheet in front throws a soft shadow over the ones behind.
    lab.x -= 0.10 * exp(-max(d + 0.02, 0.0) * 14.0) * (1.0 - inside) * there;
    inside *= there;
    vec2 uv = p / vec2(uParams[1], uParams[2]) * 0.5 + 0.5;
    vec3 tint = ramp(0.25 + 0.75 * fract(own * gap * 0.95 + 0.22 * uv.x + 0.13 * uSeed));
    tint.x += 0.10 * (0.5 - uv.y) + 0.06 * uv.x;
    lab = mix(lab, tint, inside * uParams[4] * mix(1.0, 0.45, smoothstep(0.1, 1.0, uv.y)));
    // Light caught by the edge.
    lab.x += inside * 0.16 * smoothstep(-0.012, 0.0, d) * mix(1.0, 0.25, uv.y);
  }
  return lab;
}`,

  // params: ribs, refraction, what is behind (0 lights, 1 rings, 2 bands), scale, shine, angle
  fluted: `
vec3 behind(vec2 p) {
  int kind = int(uParams[2]);
  if (kind == 1) return ramp(0.5 + 0.5 * sin(length(p - vec2(0.1, 0.55)) * uParams[3] * 6.0 + uSeed - uTime));
  if (kind == 2) return ramp(0.5 + 0.5 * sin((p.y + 0.35 * p.x + 0.12 * sin(p.x * 5.0 + uSeed)) * uParams[3] * 3.0 + uSeed - uTime));
  vec3 lab = color(0);
  for (int i = 1; i < uCount; i++) {
    float k = float(i);
    vec2 at = 0.46 * vec2(sin(k * 2.4 + uSeed * 1.9 + uTime * (0.32 + 0.09 * k)), cos(k * 1.7 + 0.8 + uSeed * 1.3 - uTime * (0.55 - 0.07 * k)));
    vec2 d = (p - at) * uParams[3];
    lab = mix(lab, color(i), exp(-2.6 * dot(d, d)));
  }
  return lab;
}
vec3 paint(vec2 q, float px) {
  vec2 p = rot(uParams[5]) * q;
  float x = p.x * uParams[0];
  float k = fract(x) - 0.5;
  // Every rib is a lens: it squeezes a wide slice of what lies behind.
  float lens = k * (0.35 + 2.6 * k * k);
  vec3 lab = behind(rot(-uParams[5]) * vec2((floor(x) + 0.5) / uParams[0] + lens * uParams[1], p.y));
  float soft = uParams[0] * px * 1.5;
  float rim = smoothstep(0.5 - 0.10, 0.5, abs(k));
  lab.x += uParams[4] * (0.55 * rim * step(k, 0.0) - 0.9 * rim * step(0.0, k) + 0.22 * exp(-pow((k + 0.22) * 9.0, 2.0)));
  lab.x -= uParams[4] * 0.5 * smoothstep(0.5 - soft, 0.5, abs(k));
  return lab;
}`,

  // params: scale, lines, thickness
  contour: `
vec3 paint(vec2 q, float px) {
  turned = uTime * 0.4;
  float f = 0.5 + 0.9 * fbm(q * uParams[0] + uSeed * 6.1, 3);
  float level = f * uParams[1];
  float width = max(fwidth(level), 0.0001);
  float line = abs(fract(level - 0.5) - 0.5) / width;
  float every = step(0.5, fract(floor(level + 0.5) / 4.0 + 0.01) < 0.05 ? 1.0 : 0.0);
  float thick = uParams[2] / (px * 1400.0) * mix(0.55, 1.1, every);
  vec3 lab = mix(color(0), color(1), smoothstep(0.15, 0.9, f));
  return mix(lab, color(2), (1.0 - smoothstep(thick * 0.5, thick * 0.5 + 1.0, line)) * mix(0.55, 1.0, every));
}`,

  // params: dots across the short side, angle, scale, contrast
  halftone: `
vec3 paint(vec2 q, float px) {
  float n = min(uParams[0], 0.28 / px);
  vec2 p = rot(uParams[1]) * q * n;
  vec2 c = floor(p) + 0.5;
  vec2 at = rot(-uParams[1]) * c / n;
  float f = 0.5 + 0.5 * sin(at.x * uParams[2] + 1.5 * sin(at.y * 2.3 + uSeed + uTime * 0.6) + uSeed - uTime * 1.2);
  f = clamp(0.5 + (f - 0.5) * uParams[3] + 0.35 * at.y, 0.0, 1.0);
  float r = 0.70 * sqrt(f);
  float soft = n * px;
  float ink = smoothstep(r + soft, r - soft, length(p - c));
  vec3 paper = mix(color(0), color(1), smoothstep(-0.6, 0.6, q.y));
  return mix(paper, mix(color(2), color(3), smoothstep(-0.6, 0.6, q.x)), ink);
}`,

  // params: drops, size, how far they get
  globs: `
vec3 paint(vec2 q, float px) {
  vec2 room = min(2.0 * canvasHalf(), 1.35) * uParams[2];
  float field = 0.0, total = 0.0001;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < int(uParams[0]); i++) {
    float k = float(i);
    // Each one wanders around its own place, and they melt when they meet.
    vec2 at = room * vec2(
      0.72 * sin(k * 2.39 + uSeed * 1.9) + 0.28 * sin(k * 1.7 + uSeed + uTime * (0.45 + 0.11 * fract(k * 0.618))),
      0.66 * cos(k * 3.88 + uSeed * 1.3) + 0.34 * cos(k * 2.9 + uSeed + uTime * (0.62 - 0.13 * fract(k * 0.382))));
    vec2 d = (q - at) / (uParams[1] * (0.72 + 0.5 * fract(k * 0.618 + 0.2 * uSeed)));
    float near = max(0.0, 1.0 - 0.22 * dot(d, d));
    near *= near;
    field += near * sqrt(near);
    sum += near * color(1 + i % (uCount - 1));
    total += near;
  }
  float level = 0.36;
  float soft = max(1.2 * fwidth(field), 0.002);
  return mix(color(0), sum / total, smoothstep(level - soft, level + soft, field));
}`,

  // params: arms, how much they wind, softness, x and y of the middle
  spiral: `
vec3 paint(vec2 q, float px) {
  vec2 d = q - vec2(uParams[3], uParams[4]) * 2.0 * canvasHalf();
  float r = length(d);
  float way = uParams[0] * atan(d.y, d.x) / (2.0 * PI) + uParams[1] * log(r + 0.015) + uSeed * 0.31 + uTime * 0.12;
  float x = fract(way) * float(uCount);
  // Towards its middle the bands get narrower than the pixels there are.
  float width = float(uCount) * px * length(vec2(uParams[0] / (2.0 * PI * r + px), uParams[1] / (r + 0.015)));
  float soft = clamp(max(uParams[2], width), 0.0, 1.0);
  int i = int(min(floor(x), float(uCount - 1)));
  vec3 lab = mix(color(i), color((i + 1) % uCount), smoothstep(1.0 - soft, 1.0, fract(x)));
  lab.x -= 0.05 * exp(-r * 9.0);
  return lab;
}`,
}

export const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`

const isPaint = (program: Program): program is PaintProgram => Object.hasOwn(PROGRAMS, program)

export function fragmentSource(program: Program): string {
  if (isPaint(program)) return `${PRELUDE}${PROGRAMS[program]}${MAIN}`
  return PRELUDE + (program === 'shade' ? SHADE_SOURCE : effectSource(program, VFX_PROGRAMS[program].blend))
}
