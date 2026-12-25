// Fragment programs of what goes over the canvas: the effects, and the shadows
// of a scene. They go by the time of the slide and nothing else, so a moment is
// always the same picture, on screen and in the file.
//
// Every effect defines `vec3 light(vec2 p, float px, vec2 uv)`:
//   p   point of a 16:9 frame of height 1 that covers the canvas, y downwards
//   px  size of an output pixel in that same unit
//   uv  point of the canvas itself, 0 to 1
// and returns the sRGB colour that mixes with what is under it.

import type { VfxBlend, VfxProgram } from '@/lib/mockup'

const TOOLS = `
/** A number between 0 and 1 of its own for each thing, and for each thing about it. */
float pick(float thing, float what) { return hash(ivec2(int(thing), int(what))); }
/** Frames an effect has gone through: it goes at 30 a second whatever the film does. */
float frames() { return floor(uTime * 30.0 + 0.05); }
/** 1 between two values and 0 out of them. */
float among(float x, float from, float to, float soft) { return smoothstep(from - soft, from + soft, x) * (1.0 - smoothstep(to - soft, to + soft, x)); }
/** Lines too thin for the pixels there are go away, instead of beating against them. */
float seen(float lines, float px) { return smoothstep(0.55, 0.3, lines * px); }
`

/** What changes nothing under each blend, and how far from it a colour can be. */
const NEUTRAL: Record<VfxBlend, { at: string; reach: string }> = { screen: { at: '0.0', reach: '1.0' }, overlay: { at: '0.5', reach: '0.5' } }

/**
 * A colour is given as what it does and how much of it there is. Mixed with a
 * background it comes to the same as the whole picture would, and it leaves a
 * canvas without one as it was.
 */
const effectMain = (blend: VfxBlend) => `
void main() {
  vec2 at = gl_FragCoord.xy * uPixel;
  at.y = uSize.y - at.y;
  float tall = max(uSize.y, uSize.x * 0.5625);
  vec3 v = light((at - 0.5 * uSize) / tall + vec2(0.888889, 0.5), uPixel / tall, at / uSize);
  v = clamp(v + (hash(ivec2(gl_FragCoord.xy)) - 0.5) / 255.0, 0.0, 1.0) - ${NEUTRAL[blend].at};
  float solid = max(max(abs(v.r), abs(v.g)), abs(v.b)) / ${NEUTRAL[blend].reach};
  fragment = vec4(${NEUTRAL[blend].at} * solid + v, solid);
}
`

const EFFECTS: Record<VfxProgram, string> = {
  // An old tube: stains of colour behind its lines, which every now and then
  // the snow takes over.
  tv: `
// What each beat of 0.4 s brings: nothing, snow, half of it, cards, bands or a glint.
const int PLAN[20] = int[20](1, 0, 0, 0, 2, 0, 1, 3, 5, 4, 1, 0, 0, 2, 1, 0, 5, 3, 4, 0);
vec3 stain(vec3 under, vec2 uv, vec2 at, vec2 size, float lean, vec3 tint, float much) {
  vec2 d = uv - at;
  d.x -= lean * d.y;
  d /= size;
  return mix(under, tint, much * exp(-dot(d, d)));
}
vec3 light(vec2 p, float px, vec2 uv) {
  float n = frames();
  float beat = floor(n / 12.0);
  float gone = n - 12.0 * beat;
  int plan = PLAN[int(mod(beat, 20.0))];
  bool opening = beat < 0.5;

  vec3 v = mix(vec3(0.60, 0.56, 0.55), vec3(0.65, 0.66, 0.61), exp(-pow((uv.x - 0.52) / 0.32, 2.0) - pow((uv.y - 0.10) / 0.34, 2.0)));
  v = stain(v, uv, vec2(0.17, 0.80), vec2(0.10, 0.34), 0.0, vec3(0.60, 0.57, 0.43), 0.6);
  v = stain(v, uv, vec2(0.29, 0.62), vec2(0.075, 0.60), 0.16, vec3(0.63, 0.47, 0.47), 0.8);
  v = stain(v, uv, vec2(0.375, 0.34), vec2(0.05, 0.40), 0.06, vec3(0.60, 0.66, 0.54), 0.6);
  v = stain(v, uv, vec2(0.50, 0.74), vec2(0.10, 0.36), 0.0, vec3(0.67, 0.45, 0.70), 0.85);
  v = stain(v, uv, vec2(0.88, 0.34), vec2(0.19, 0.46), 0.0, vec3(0.30, 0.32, 0.51), 0.92);
  v = stain(v, uv, vec2(0.665, 0.66), vec2(0.105, 0.27), -0.34, vec3(0.48, 0.33, 0.69), 0.92);
  v = stain(v, uv, vec2(0.89, 0.80), vec2(0.12, 0.20), -0.6, vec3(0.13, 0.32, 0.42), 0.9);

  // At times the violet is seen through a mesh.
  vec2 heart = (uv - vec2(0.70, 0.62)) / vec2(0.17, 0.30);
  if (plan == 0 && pick(beat, 6.0) < 0.45) v *= 1.0 + 0.20 * seen(96.0, px) * cos(2.0 * PI * p.x * 96.0) * exp(-dot(heart, heart));

  float snow = 0.0;
  if (plan == 1 && gone < (opening ? 8.0 : 2.0 + floor(4.0 * pick(beat, 2.0)))) {
    snow = 1.0 - 0.14 * step(uv.y, 0.2 + 0.5 * pick(beat, 3.0));
  } else if (plan == 2 && gone < 8.0) {
    vec2 side = abs(uv - vec2(0.65, 0.52)) - vec2(0.44, 0.34);
    snow = 0.9 * smoothstep(0.045, 0.0, length(max(side, 0.0)));
  } else if (plan == 4 && gone < 9.0) {
    float top = 0.18 + 0.09 * pick(n, 4.0);
    snow = 0.94 * max(among(uv.y, top, top + 0.17, 0.006), among(uv.y, top + 0.26, top + 0.35, 0.006));
  }
  vec2 spot = vec2(uv.x - 0.67 + 0.36 * (uv.y - 0.66), uv.y - 0.66) / vec2(0.08, 0.15);
  float peek = step(0.4, pick(beat, 5.0)) * exp(-dot(spot, spot));
  v = mix(v, mix(vec3(0.80, 0.83, 0.87), vec3(0.80, 0.52, 0.86), 0.55 * peek), snow);

  if (plan == 3 && gone < 10.0) {
    for (int i = 0; i < 4; i++) {
      float hand = i % 2 == 0 ? 1.0 : -1.0;
      vec2 d = uv - vec2(0.54 - 0.28 * hand + 0.02 * pick(float(i), 7.0), i < 2 ? 0.13 : 0.45);
      d.x -= 0.10 * hand * d.y;
      v = mix(v, vec3(0.76, 0.81, 0.83), 0.62 * among(d.x, -0.025, 0.025, 0.003) * among(d.y, 0.0, 0.15, 0.005));
    }
  }

  // A line that is lost for a moment.
  float lost = floor(n / 3.0);
  if (pick(lost, 11.0) > 0.8) {
    float y = pick(lost, 12.0);
    float from = pick(lost, 13.0) * 0.8;
    v += 0.34 * among(uv.y, y, y + 0.010, 0.002) * among(uv.x, from, from + 0.12, 0.01) * smoothstep(-0.1, 0.4, noise(vec2(uv.x * 26.0, lost)));
  }

  float lines = 105.0;
  v *= 0.95 + (0.18 - 0.05 * snow) * seen(lines, px) * cos(2.0 * PI * (p.y * lines + vec3(0.0, 0.11, 0.05)));
  float fine = max(1.0 / 1080.0, px);
  float row = floor(p.y / fine);
  ivec2 speck = ivec2(int(floor(p.x / fine / 5.0 + 7.0 * pick(row, n))), int(row)) + ivec2(int(n) * 131, int(n) * 57);
  v += (opening ? 0.40 : 0.13 + 0.04 * snow) * (hash(speck) - 0.5) + (opening ? 0.14 : 0.07) * (vec3(hash(speck + 311), hash(speck + 733), hash(speck + 977)) - 0.5);

  // Dust that shines as it goes by, and at times a glint on the glass.
  for (int i = 0; i < 5; i++) {
    float k = float(i) + 9.0 * floor(uTime / 2.4 + 0.2 * float(i));
    vec2 d = p - vec2(0.3 + 1.2 * pick(k, 15.0), 0.15 + 0.7 * pick(k, 16.0)) - vec2(0.03, -0.02) * uTime;
    v += 0.5 * (1.0 - snow) * sin(PI * fract(uTime / 2.4 + 0.2 * float(i))) * exp(-length(d) * 190.0);
  }
  if (plan == 5) {
    vec2 d = rot(0.26) * (p - vec2(1.43, 0.60));
    float rays = 0.0;
    for (int i = 0; i < 4; i++) {
      rays += exp(-abs(d.y) * 380.0 - abs(d.x) * (i % 2 == 0 ? 11.0 : 22.0));
      d = rot(PI / 4.0) * d;
    }
    v += sin(PI * (gone + 0.5) / 12.0) * vec3(0.86, 0.96, 1.0) * (0.75 * rays + 0.8 * exp(-length(d) * 34.0));
  }

  // The glass is rounder than the canvas.
  vec2 rim = abs(uv - 0.5) * vec2(2.0, 1.76);
  return clamp(v, 0.0, 1.0) * (1.0 - smoothstep(0.70, 1.18, pow(pow(rim.x, 3.2) + pow(rim.y, 3.2), 0.3125)));
}`,

  // A tape seen on its own lines, with bars of noise that roll down.
  vhs: `
float bar(float y, float at, float tall, float up, float down) { return smoothstep(at - tall - up, at - tall + up, y) * (1.0 - smoothstep(at + tall - down, at + tall + down, y)); }
float fall(float from, float pace) { return mod(from + 0.5 + uTime * pace, 2.2) - 0.5; }
vec3 light(vec2 p, float px, vec2 uv) {
  float n = frames();
  float y = uv.y + 0.0035 * noise(vec2(uv.x * 7.0, n));
  // Its light holds for some frames, and jumps.
  float held = floor(n / 3.0 + 0.8 * noise(vec2(n * 0.31, 3.0)));
  float level = 0.205 + 0.03 * noise(vec2(uTime * 0.7, 5.0));
  level += (0.30 + 0.16 * pick(held, 1.0)) * (0.80 + 0.20 * cos(uTime * 1.1)) * bar(y, fall(0.485, 0.066), 0.062, 0.050, 0.026);
  level += (0.05 + 0.17 * (0.5 - 0.5 * cos(uTime * 0.9))) * bar(y, fall(0.20, 0.045), 0.15, 0.09, 0.06);
  level += 0.22 * bar(y, fall(1.04, 0.060), 0.18, 0.15, 0.04);
  level += (0.20 + 0.06 * pick(held, 2.0)) * bar(y, fall(-0.22, 0.070), 0.11, 0.05, 0.06);
  level += (0.24 + 0.14 * pick(held, 3.0)) * bar(y, fall(-0.44, 0.092), 0.12, 0.04, 0.05);
  level += 0.17 * bar(y, fall(1.44, 0.080), 0.08, 0.06, 0.03);
  level *= 1.0 - 0.60 * bar(y, fall(1.30, -0.055), 0.07, 0.02, 0.02);

  // It loses its place for a moment, and all of the rows look the same.
  float lap = mod(uTime, 9.0);
  float lost = step(4.0, lap) * step(lap, 4.3);
  level = mix(level, 0.24, lost);

  float lines = 240.0;
  float row = floor(p.y * lines);
  float comb = mix(0.5, 0.5 + 0.5 * cos(2.0 * PI * (p.y * lines - 0.5)), seen(lines, px));
  float v = level * (1.0 + (0.48 - 0.34 * lost) * (comb - 0.5)) + (0.05 - 0.04 * lost) * (pick(row, n + 2.0) - 0.5);

  // The dark is full of snow; the light, of rows that smear.
  float dark = (1.0 - smoothstep(0.27, 0.46, level)) * (1.0 - lost);
  float fine = max(1.0 / 1080.0, px);
  float thin = floor(p.y / max(0.5 / lines, px));
  float salt = hash(ivec2(int(floor(p.x / fine / 2.4 + 11.0 * pick(thin, n + 5.0))), int(thin)) + ivec2(int(n) * 97, int(n) * 41));
  v += dark * (0.46 * smoothstep(0.62, 1.0, salt) * mix(0.55, comb, seen(lines, px)) - 0.055);
  v += (0.035 + 0.05 * dark) * (1.0 - 0.8 * lost) * (hash(ivec2(int(floor(p.x / fine / 9.0 + 5.0 * pick(thin, n + 9.0))), int(thin)) + ivec2(int(n) * 31, 77)) - 0.5);
  v += (0.10 - 0.08 * lost) * (1.0 - 0.6 * dark) * noise(vec2(p.x * 5.0 + 7.3 * row, row * 0.31 + n * 1.7)) + 0.04 * (1.0 - dark) * noise(vec2(p.x * 9.0, p.y * 34.0 + n * 0.6));
  return vec3(v);
}`,

  // A picture that does not hold: lines that bend, and blocks of light that
  // come and go from one frame to the next.
  'vhs-glitch': `
// A lap of 42 frames: lines, light to a side, what is left of it, dark, a block or a column.
const int PLAN[42] = int[42](0, 0, 1, 1, 1, 1, 1, 2, 2, 3, 0, 0, 0, 4, 4, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 4, 4, 4, 5, 5, 5, 4, 3, 0, 0);
vec3 light(vec2 p, float px, vec2 uv) {
  float n = frames();
  float lap = floor(n / 42.0);
  float beat = n - 42.0 * lap;
  int plan = PLAN[int(beat)];
  float shot = 97.0 * lap + floor(beat / 2.5);

  // Lines that open from a row of the picture, now wide and now fine.
  float from = pick(shot, 3.0);
  float y = from + (p.y - from) * (1.0 + 0.11 * (pick(shot, 4.0) - 0.4) * (p.x - 0.9)) + 0.04 * (pick(shot, 5.0) - 0.4) * p.x;
  float close = smoothstep(0.25, 0.75, pick(shot, 6.0));
  float lines = mix(98.0, 172.0, close);
  float row = floor(y * lines);
  float dash = noise(vec2(p.x * 8.0 + 13.7 * row, row * 3.1 + shot));
  float comb = mix(0.5, 0.5 + 0.5 * cos(2.0 * PI * (y * lines - 0.5) + 0.7 * dash), seen(lines, px));

  // From olive to teal, with a light that spills over them.
  float tone = pick(shot, 7.0);
  vec3 v = mix(mix(vec3(0.27, 0.31, 0.20), vec3(0.25, 0.38, 0.29), tone), mix(vec3(0.24, 0.32, 0.25), vec3(0.34, 0.45, 0.46), pick(shot, 8.0)), smoothstep(0.0, 1.0, uv.x + 0.2 * (uv.y - 0.5)));
  float grow = beat > 20.0 && beat < 26.0 ? 0.35 + 0.13 * (beat - 20.0) : pick(shot, 11.0);
  vec2 spill = (uv - vec2(pick(shot, 9.0), pick(shot, 10.0))) / vec2(0.55, 0.40);
  v = mix(v, mix(vec3(0.56, 0.74, 0.64), vec3(0.58, 0.72, 0.76), tone), 0.85 * grow * exp(-dot(spill, spill)));
  v *= 1.0 + mix(1.25, 0.55, close) * (comb - 0.5) + 0.16 * dash;
  // Each line takes a colour of its own.
  float stray = 0.085 * close * smoothstep(0.1, 0.8, pick(shot, 12.0));
  v += stray * cos(2.0 * PI * (0.9 * noise(vec2(p.x * 5.0 + 5.1 * row, row * 1.7 + shot)) + 0.21 * row + vec3(0.0, 0.33, 0.67)));

  vec3 dark = mix(vec3(0.115, 0.235, 0.205), vec3(0.05, 0.155, 0.045), pick(shot, 13.0));
  dark = mix(dark, vec3(0.15, 0.22, 0.18), 0.6 * smoothstep(-0.2, 0.5, noise(uv * vec2(3.0, 2.0) + shot)));
  float split = 0.2 + 0.5 * pick(shot, 14.0);
  float ragged = 0.03 * (hash(ivec2(int(row), int(shot))) - 0.5);
  if (plan == 3) v = dark;
  if (plan == 4) {
    // What stays on is a corner of it.
    float wall = 0.36 + 0.25 * pick(shot, 15.0);
    v = mix(dark, v, smoothstep(wall - 0.01, wall + 0.05, uv.x + ragged) * smoothstep(split - 0.004, split + 0.004, uv.y));
  }

  if (plan == 1 || plan == 2 || plan == 5) {
    float jump = 97.0 * lap + beat;
    float left = plan == 2 ? -1.0 : plan == 1 ? 0.40 - 0.045 * (beat - 2.0) + 0.08 * (pick(jump, 16.0) - 0.5) : 0.24 + 0.10 * pick(jump, 16.0);
    float right = plan == 1 ? 2.0 : plan == 2 ? 0.20 - 0.06 * (beat - 7.0) : 0.86 - 0.035 * (beat - 26.0) + 0.05 * pick(jump, 17.0);
    float x = uv.x + 0.010 * sin(uv.y * 3.1 + shot) + 0.007 * (comb - 0.5) + 0.10 * ragged;
    if (plan == 5) v = mix(v, dark, smoothstep(right - 0.01, right + 0.02, x) * step(uv.y, split) + (1.0 - smoothstep(left - 0.02, left + 0.01, x)) * step(0.5, pick(shot, 18.0)));
    // It burns out, and each colour ends at its own place.
    float wide = 0.35 + 0.65 * pick(shot, 19.0);
    vec3 rise = smoothstep(left + wide * vec3(-0.012, 0.010, 0.030), left + 0.010 + wide * vec3(0.022, 0.054, 0.080), vec3(x));
    vec3 set = 1.0 - smoothstep(right - 0.010 - wide * vec3(0.020, 0.011, 0.002), right + wide * vec3(-0.004, 0.006, 0.017), vec3(x));
    v = mix(v, vec3(0.94, 0.985, 0.98) * (0.95 + 0.08 * (comb - 0.5)), rise * set);
  }
  return v;
}`,

  // Light that gets into the camera: a cold one, a white one and a warm one,
  // and nothing in between.
  'light-leak': `
float ring(vec2 p, vec2 at, float r, float inner, float outer) {
  float d = length(p - at) - r;
  return d < 0.0 ? exp(d / inner) : exp(-d / outer);
}
float disc(vec2 p, vec2 at, float r, float soft) { return smoothstep(r + soft, r - soft, length(p - at)); }
float spark(vec2 d) {
  d = rot(0.3) * d;
  return exp(-abs(d.x * d.y) * 9000.0 - length(d) * 60.0);
}
vec3 light(vec2 p, float px, vec2 uv) {
  float t = mod(uTime, 6.0);
  vec3 v = vec3(0.0);

  float cold = smoothstep(0.80, 1.28, t) * (1.0 - smoothstep(1.34, 1.72, t));
  if (cold > 0.0) {
    float grow = 0.35 * (t - 1.3);
    float corner = length(p - vec2(1.80, -0.06));
    vec3 a = mix(vec3(0.60, 0.63, 0.76), vec3(0.76, 0.79, 0.93), exp(-corner * 0.9));
    a = mix(a, vec3(1.02), exp(-corner * corner * 4.2));
    a *= 0.94 + 0.12 * smoothstep(0.75, 0.1, abs(uv.x - 0.42 - 0.3 * uv.y));
    vec2 lens = vec2(0.10 - 0.5 * grow, 0.99);
    a += vec3(0.02, 0.02, 0.07) * disc(p, lens, 0.70, 0.012) + vec3(0.03, 0.02, 0.24) * ring(p, lens, 0.695, 0.035, 0.008);
    a += vec3(0.07, 0.03, -0.02) * ring(p, vec2(-0.20, 1.24), 1.27 + grow, 0.012, 0.02) + vec3(0.05, 0.03, 0.0) * ring(p, vec2(-0.34, 1.05), 1.02 + grow, 0.010, 0.012);
    vec2 bead = vec2(0.17 - 1.2 * grow, 0.905);
    a += vec3(0.07, 0.03, 0.22) * disc(p, bead, 0.168, 0.004) + vec3(0.10, 0.08, 0.22) * ring(p, bead, 0.166, 0.014, 0.004);
    a += vec3(0.05, 0.02, 0.13) * disc(p, bead - vec2(0.17, -0.02), 0.20, 0.004) + vec3(0.16, 0.07, 0.10) * ring(p, bead - vec2(0.17, -0.02), 0.198, 0.010, 0.004);
    a += 0.5 * spark(p - bead - vec2(0.02, 0.01));
    vec2 sun = vec2(1.64, 0.06);
    a += (1.0 - smoothstep(1.08, 1.24, t)) * (vec3(0.05, 0.02, 0.16) * disc(p, sun, 0.21, 0.004) + 0.9 * spark(p - sun));
    v += a * mix(cold, sqrt(cold), exp(-corner * 2.2));
  }

  float white = smoothstep(2.90, 3.26, t) * (1.0 - smoothstep(3.46, 3.84, t));
  if (white > 0.0) {
    float turn = smoothstep(3.24, 3.38, t);
    vec3 gold = mix(vec3(0.74, 0.70, 0.55), vec3(0.72, 0.58, 0.38), smoothstep(0.0, 0.6, uv.x + 0.15 * uv.y));
    gold = mix(gold, vec3(0.80, 0.53, 0.42), 0.85 * exp(-pow((uv.x - 0.58) / 0.20, 2.0) - pow((uv.y - 0.78) / 0.28, 2.0)));
    gold = mix(gold, vec3(0.80, 0.48, 0.50), 0.8 * exp(-pow((uv.x - 0.80) / 0.07, 2.0) - pow((uv.y - 0.60) / 0.28, 2.0)));
    gold = mix(gold, vec3(0.50, 0.63, 0.42), 0.8 * exp(-pow((uv.x - 0.20) / 0.10, 2.0) - pow((uv.y - 0.72) / 0.28, 2.0)));
    // It ends at the rim of a lens.
    float rim = length(p - vec2(0.42, 0.02));
    gold = mix(gold, vec3(0.60, 0.44, 0.44), smoothstep(1.215, 1.23, rim));
    gold = mix(gold, mix(vec3(0.17, 0.15, 0.20), vec3(0.08, 0.32, 0.16), uv.y), smoothstep(1.33, 1.37, rim));
    gold += vec3(0.16, 0.13, 0.11) * ring(p, vec2(0.42, 0.02), 1.22, 0.010, 0.010);
    vec2 far = vec2(1.75, 1.42);
    float drift = 0.12 * (t - 3.2);
    gold += vec3(0.60, 0.68, 0.85) * ring(p, far, 2.02 + drift, 0.022, 0.03) + vec3(0.42, 0.52, 0.80) * ring(p, far, 1.955 + drift, 0.010, 0.012) + vec3(0.45, 0.40, 0.24) * ring(p, far, 1.87 + drift, 0.028, 0.008) + vec3(0.30, 0.36, 0.44) * ring(p, far, 2.11 + drift, 0.02, 0.02);
    // Then all of it goes pale from a side.
    float reach = 0.60 - 0.34 * uv.y + 0.05 * sin(uv.y * 4.0) + 0.10 * (t - 3.4);
    vec3 pale = mix(vec3(0.63, 0.61, 0.74), vec3(0.89, 0.93, 1.0), smoothstep(reach + 0.02, reach - 0.22, uv.x));
    pale += vec3(-0.05, -0.05, 0.13) * exp(-pow((uv.x - reach + 0.08) / 0.05, 2.0));
    float late = smoothstep(3.44, 3.62, t) * smoothstep(0.30, 0.55, uv.x) * smoothstep(0.15, 0.75, uv.y);
    pale = mix(pale, mix(vec3(0.62, 0.38, 0.72), vec3(0.78, 0.38, 0.46), smoothstep(0.45, 0.95, uv.x)), 0.75 * late);
    v += mix(gold, pale, turn) * white;
  }

  float warm = smoothstep(4.02, 4.26, t) * (1.0 - smoothstep(5.66, 5.90, t));
  if (warm > 0.0) {
    float s = t - 4.45;
    float open = smoothstep(-0.34, 0.02, s);
    float x = uv.x + 0.05 * (uv.y - 0.5) * (uv.y - 0.5) - 0.13 * (1.0 - open) * (uv.y - 0.5);
    float edge = mix(0.40, 0.80, open) - 0.05 * smoothstep(0.02, 0.25, s) + 0.24 * smoothstep(0.30, 0.62, s) + 0.010 * sin(uv.y * 5.0 + t);
    vec3 amber = mix(vec3(0.38, 0.33, 0.25), vec3(0.40, 0.285, 0.145), smoothstep(0.06, 0.32, x));
    amber = mix(amber, vec3(0.25, 0.145, 0.06), smoothstep(edge - 0.46, edge - 0.24, x));
    amber = mix(amber, vec3(0.42, 0.205, 0.055), exp(-pow((x - edge + 0.055) / 0.07, 2.0)));
    amber = mix(amber, vec3(0.10, 0.070, 0.055), smoothstep(edge - 0.015, edge + 0.045, x));
    float slide = 0.09 * open - 0.10 * smoothstep(0.1, 0.6, s);
    float arcs = 0.55 * exp(-pow((x - 0.005 - slide) / 0.006, 2.0)) + exp(-pow((x - 0.080 - slide) / 0.007, 2.0)) + 0.8 * exp(-pow((x - 0.125 - slide) / 0.006, 2.0));
    amber -= 0.12 * among(x, 0.015 + slide, 0.072 + slide, 0.010) * vec3(1.0, 0.85, 0.6);
    amber += arcs * vec3(0.24, 0.21, 0.18) * (0.75 + 0.25 * sin(uv.y * 4.0 + 1.0));
    amber *= 1.0 - 0.36 * smoothstep(0.1, 0.42, s);
    float shade = smoothstep(0.24, 0.70, uv.x - 0.16 * (0.5 - uv.y) - 0.30 * (t - 5.3) * (0.7 - uv.y));
    vec3 dust = mix(vec3(0.45, 0.40, 0.32), vec3(0.265, 0.200, 0.145), shade) * (0.66 + 0.34 * smoothstep(5.30, 5.56, t));
    v += mix(amber, dust, smoothstep(5.10, 5.28, t)) * warm * (0.95 + 0.05 * sin(t * 23.0));
  }

  // Film is never flat.
  v *= 1.0 + 0.05 * (hash(ivec2(gl_FragCoord.xy / max(1.0, 0.0011 / px)) + ivec2(int(frames()) * 53, 7)) - 0.5);
  return v;
}`,

  // An interface that fails: a worn grid, marks, and bursts of broken lines.
  'tech-glitch': `
// What a burst is made of: where, and how large.
const vec4 PARTS[24] = vec4[24](
  vec4(0.00, 0.352, 0.44, 0.012), vec4(1.10, 0.368, 0.24, 0.009), vec4(1.34, 0.364, 0.19, 0.018), vec4(1.22, 0.150, 0.27, 0.022),
  vec4(0.53, 0.474, 0.098, 0.011), vec4(0.650, 0.458, 0.056, 0.006), vec4(0.210, 0.232, 0.062, 0.007), vec4(1.52, 0.462, 0.062, 0.022),
  vec4(0.312, 0.758, 0.050, 0.022), vec4(0.392, 0.786, 0.052, 0.019), vec4(1.02, 0.822, 0.046, 0.016), vec4(1.240, 0.434, 0.036, 0.021),
  vec4(1.145, 0.441, 0.022, 0.008), vec4(1.352, 0.432, 0.026, 0.007), vec4(1.64, 0.404, 0.058, 0.004), vec4(1.685, 0.744, 0.044, 0.020),
  vec4(0.28, 0.600, 0.74, 0.024), vec4(0.84, 0.536, 0.86, 0.036), vec4(0.00, 0.806, 0.88, 0.036), vec4(0.84, 0.742, 0.26, 0.024),
  vec4(0.03, 0.654, 0.022, 0.010), vec4(1.300, 0.572, 0.013, 0.006), vec4(1.70, 0.640, 0.050, 0.022), vec4(1.755, 0.678, 0.020, 0.018));
// Their kind (dash, ticks, box, panel or dots), how bright, and the frames they stay for.
const vec3 WAYS[24] = vec3[24](
  vec3(1, 0.62, 4), vec3(1, 0.34, 4), vec3(1, 0.95, 4), vec3(1, 0.30, 4), vec3(0, 1.0, 7), vec3(0, 0.8, 7), vec3(0, 0.95, 3), vec3(3, 1.0, 6),
  vec3(3, 0.85, 14), vec3(2, 0.75, 8), vec3(2, 0.65, 8), vec3(2, 0.65, 8), vec3(0, 0.75, 6), vec3(0, 0.95, 6), vec3(0, 0.8, 6), vec3(3, 0.9, 6),
  vec3(4, 0.36, 4), vec3(4, 0.34, 4), vec3(4, 0.34, 7), vec3(4, 0.32, 4), vec3(2, 0.4, 5), vec3(0, 0.6, 14), vec3(2, 0.7, 19), vec3(2, 0.55, 19));
float mark(vec2 d, float size, float thick, float px) {
  d = abs(d);
  return smoothstep(px, -px, min(d.x, d.y) - thick) * smoothstep(px, -px, max(d.x, d.y) - size);
}
float inside(vec2 d, vec2 size, float px) { return among(d.x, 0.0, size.x, 0.7 * px) * among(d.y, 0.0, size.y, 0.7 * px); }
float scratch(vec2 p, float seed) {
  float v = noise(vec2(p.x * 13.0 + 0.35 * noise(p * vec2(9.0, 7.0) + seed) + 0.8 * p.y * noise(vec2(p.x * 2.0, seed)), p.y * 0.55) + seed);
  return smoothstep(0.014, 0.003, abs(v)) * smoothstep(-0.05, 0.25, noise(vec2(p.x * 9.0, p.y * 8.0) + 3.0 * seed));
}
vec3 light(vec2 p, float px, vec2 uv) {
  float gap = 1.0 / 55.0;
  float line = floor(p.y / gap);
  vec2 point = vec2(fract(p.x / gap + 0.5 * mod(line, 2.0)) - 0.5, fract(p.y / gap) - 0.5) * gap;
  float dot_ = smoothstep(0.0013 + px, 0.0013 - 0.5 * px, length(point)) * smoothstep(0.9, 0.3, px / 0.003);
  float v = dot_ * (line < 2.0 ? 0.42 : 0.14 + 0.12 * fbm(p * 2.3 + 4.0, 3));
  float worn = smoothstep(-0.25, 0.35, noise(p * vec2(2.4, 1.9) + 3.7));
  v += worn * (0.20 * scratch(p, 1.0) + 0.17 * scratch(p * 1.6, 8.0) + 0.14 * scratch(p * 2.3, 21.0));
  vec3 stain = vec3(0.020, 0.028, 0.021) * smoothstep(0.0, 0.6, fbm(p * 2.1 + 9.0, 3) + 0.15);

  // Crosses that stay for a moment, each in its turn.
  for (int i = 0; i < 2; i++) {
    float turn = uTime / 0.36 + 0.45 * float(i) + 5.0;
    float which = floor(turn) * 2.0 + float(i);
    if (pick(which, 1.0) > 0.62) continue;
    vec2 d = p - vec2(0.12 + 1.54 * pick(which, 2.0), 0.12 + 0.76 * pick(which, 3.0));
    bool tilted = pick(which, 4.0) < 0.76;
    if (tilted) d = rot(PI / 4.0) * d;
    v = max(v, mark(d, pick(which, 5.0) < 0.45 ? 0.028 : 0.042, pick(which, 6.0) < 0.5 ? 0.0058 : 0.0025, px));
    // Now and then one of them takes most of the frame.
    if (tilted && pick(which, 7.0) < 0.12) v = max(v, 0.36 * mark(d, 0.53, 0.0009, px));
  }

  // The burst: always the same one, of which less and less is left.
  float held = mod(frames() + 2.0, 42.0);
  if (held < 20.0) {
    float broken = held < 4.0 ? 0.0 : 1.0;
    for (int i = 0; i < 24; i++) {
      vec4 part = PARTS[i];
      vec3 way = WAYS[i];
      if (held >= way.z) continue;
      vec2 d = p - part.xy;
      // Half of them jump aside when it breaks.
      if (i % 2 == 0) d.x += 0.13 * broken * (pick(float(i), 21.0) - 0.4);
      float body = inside(d, part.zw, px);
      if (body <= 0.0) continue;
      vec2 at = d / part.zw;
      float lit = 1.0;
      if (way.x > 3.5) lit = mix(0.3, step(0.52, fract(d.x * 158.0)) * step(0.62, fract(d.y * 118.0)), seen(140.0, px)) * (0.75 + 0.75 * pick(floor(d.x * 9.0), floor(d.y * 118.0) + float(i)));
      else if (way.x > 2.5) lit = max(max(step(at.y, 0.2), 0.8 * step(0.86, at.y)), 0.14);
      else if (way.x > 1.5) lit = 0.7 + 0.3 * at.x;
      else if (way.x > 0.5) lit = mix(0.6, step(0.4, fract(d.x * 216.0)), seen(190.0, px)) * (0.40 + 0.60 * smoothstep(-0.2, 0.3, noise(vec2(p.x * 7.0, float(i)))));
      v = max(v, body * lit * way.y);
    }
    // What it breaks into: rows that smear, and a last one that crosses it all.
    if (held >= 4.0 && held < 8.0) {
      float rows = floor(p.y * 88.0);
      float smear = among(p.y, 0.262, 0.402, 0.002) * smoothstep(0.02, 0.22, noise(vec2(p.x * 4.5 + 9.7 * rows, rows * 5.1)));
      v = max(v, smear * (0.05 + 0.17 * pick(rows, floor(p.x * 11.0))) * mix(0.8, 0.65 + 0.35 * step(0.4, fract(p.x * 216.0)), seen(190.0, px)));
    }
    if (held >= 13.0 && held < 16.0) v = max(v, 0.30 * among(p.y, 0.404, 0.462, 0.002) * mix(0.3, step(0.52, fract(p.x * 158.0)) * step(0.55, fract(p.y * 118.0)), seen(140.0, px)) * (0.5 + pick(floor(p.x * 7.0), floor(p.y * 118.0))));
  }
  return vec3(v) + stain;
}`,

  // Specks out of focus that go up, the nearer the larger.
  particles: `
float bokeh(vec2 d, float r, float turn, float soft) {
  float k = PI / 13.0;
  float a = mod(atan(d.y, d.x) + turn, 2.0 * k) - k;
  float edge = r * mix(cos(k) / cos(a), 1.0, smoothstep(0.1, 0.4, soft / r));
  return 1.0 - smoothstep(edge - soft, edge + soft, length(d));
}
vec3 light(vec2 p, float px, vec2 uv) {
  float v = 0.0;
  for (int i = 0; i < 17; i++) {
    float k = float(i);
    // Two of them are so near that they are just a glow.
    bool near = i < 2;
    bool small = i > 11;
    float r = near ? 0.27 + 0.07 * k : small ? mix(0.055, 0.080, pick(k, 1.0)) : mix(0.090, 0.145, pick(k, 1.0)) + (i == 4 ? 0.06 : 0.0);
    float span = (near ? 2.6 : 1.5) + 2.0 * r;
    float way = pick(k, 2.0) + uTime * mix(0.30, 0.44, pick(k, 3.0)) / span;
    float lap = floor(way);
    float y = 1.02 + r - fract(way) * span;
    float x = -0.04 + 1.86 * pick(k + 40.0 * lap, 4.0) + 0.16 * (y - 0.5) * (pick(k, 5.0) + 0.1);
    vec2 d = p - vec2(x, y);
    if (dot(d, d) > 2.9 * r * r) continue;
    float soft = near ? 0.34 : small ? 0.22 : pick(k, 6.0) < 0.3 ? 0.10 : 0.045;
    float body = bokeh(d, r, k, r * soft + px);
    // Glass leaves its rows on the sharp ones, and they come and go.
    float rows = near || small ? 1.0 : 1.0 - 0.16 * smoothstep(-0.1, 0.5, noise(vec2(dot(d, vec2(cos(k), sin(k))) * 42.0, k)));
    float shine = mix(0.10, 0.175, pick(k, 7.0)) * (0.80 + 0.20 * sin(uTime * (0.5 + pick(k, 8.0)) + 6.0 * pick(k, 9.0)));
    v = 1.0 - (1.0 - v) * (1.0 - body * rows * shine);
  }
  // Dust: a few grey spots, and points that shine.
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float cells = i < 1 ? 5.0 : i < 2 ? 4.4 : i < 3 ? 5.6 : 7.5;
    vec2 g = (p + uTime * vec2(0.055 - 0.04 * k, 0.33 - 0.03 * k)) * cells + 31.7 * k;
    ivec2 c = ivec2(floor(g));
    vec2 of = vec2(hash(c + ivec2(5, i * 37)), hash(c + ivec2(i * 91, 8)));
    if (of.x > (i < 1 ? 0.34 : 0.30)) continue;
    float r = i < 1 ? mix(0.0075, 0.0135, of.y) : mix(0.0012, 0.0036, of.y);
    float d = length(fract(g) - 0.18 - 0.64 * hash2(c + ivec2(i * 71, 13))) / cells;
    float bright = i < 1 ? mix(0.08, 0.26, of.x / 0.34) : mix(0.55, 1.0, of.y);
    v += (1.0 - v) * bright * smoothstep(r + (i < 1 ? 0.0025 : 0.0) + px, r - px, d) * min(1.0, r / (0.6 * px));
  }
  return vec3(v);
}`,

  // Dust in the light: a haze that drifts, and points that catch it in turns.
  glitter: `
vec3 light(vec2 p, float px, vec2 uv) {
  vec2 drift = vec2(-0.012, 0.008) * uTime;
  vec2 q = p + 0.22 * vec2(fbm(p * 1.2 + drift * 2.0, 3), fbm(p * 1.2 + 7.0 - drift, 3));
  float away = dot(q - vec2(0.90, 0.42), normalize(vec2(0.42, 1.0)));
  float haze = away < 0.0 ? 0.090 * smoothstep(0.02, -0.52, away) : 0.118 * smoothstep(-0.02, 0.62, away);
  vec3 v = vec3(haze * (0.95 + 0.35 * fbm(p * 1.9 - drift * 3.0, 3)) + 0.020);

  // A lens parts the colours of a light, more so away from its middle.
  float part = (0.889 - p.x) * 0.0086;
  for (int i = 0; i < 5; i++) {
    float k = float(i);
    bool halo = i < 2;
    float cells = halo ? 7.0 + 2.0 * k : 6.0 + 3.5 * k;
    vec2 g = (p + drift * (1.7 - 0.25 * k)) * cells + 17.3 * k;
    ivec2 c = ivec2(floor(g));
    vec2 of = vec2(hash(c + ivec2(3, i * 53)), hash(c + ivec2(i * 29, 11)));
    if (of.x > 0.52) continue;
    vec2 d = (fract(g) - 0.24 - 0.52 * hash2(c + ivec2(i * 83, 19))) / cells;
    float glint = pow(0.5 + 0.5 * sin(uTime * (1.1 + 2.6 * of.y) + 40.0 * of.x), 2.0);
    float shine = mix(halo ? 0.3 : 0.2, 1.0, glint) * (0.45 + 0.55 * of.y);
    float r = max((halo ? 0.0021 : mix(0.0009, 0.0021, of.y * of.y)) * (0.7 + 0.3 * shine), 0.62 * px);
    v = max(v, vec3(shine * smoothstep(r + 0.6 * px, r - 0.6 * px, length(rot(0.5 + of.y) * d * vec2(0.86, 1.2)))));
    if (!halo) continue;
    vec3 x = (d.x + part * vec3(-1.0, 0.0, 1.0)) / 0.0066;
    v += shine * (0.40 * exp(-x * x - d.y * d.y / 0.000036) + 0.055 * pow(max(0.0, 1.0 - length(d) * cells / 0.24), 2.0));
  }
  return v;
}`,
}

/**
 * The shadow of something the air moves. The picture is white where the light
 * falls; what comes out is plain black, or white, as solid as there is of it.
 *
 * params: 1 to give the light instead of the shadow, how much its leaves sway,
 * and where the light goes to.
 */
const SHADE = `
uniform sampler2D uPicture;
void main() {
  vec2 at = gl_FragCoord.xy * uPixel;
  at.y = uSize.y - at.y;
  vec2 frame = vec2(textureSize(uPicture, 0));
  frame /= frame.y;
  // The picture covers the canvas, and a little more: its edges are never seen.
  vec2 way = vec2(uParams[2], uParams[3]);
  vec2 p = (at - 0.5 * uSize) / max(uSize.y, uSize.x / frame.x) / (1.0 + 0.06 * max(abs(way.x) / frame.x, abs(way.y)) + 0.025 * uParams[1]);

  // Each branch goes at its own pace, and all of them more when it blows.
  float gust = 0.72 + 0.28 * sin(uTime * 0.47 + 1.3);
  vec2 own = 5.5 * vec2(noise(p * 1.35 + 3.0), noise(p * 1.35 + 11.0));
  vec2 sway = vec2(
    0.68 * sin(uTime * 1.25 + own.x) + 0.32 * sin(uTime * 2.7 + 2.0 * own.y + 1.7),
    0.42 * sin(uTime * 1.05 + own.y + 0.8) + 0.18 * sin(uTime * 2.3 + 2.0 * own.x));
  vec2 flutter = 0.22 * vec2(sin(uTime * 4.1 + 14.0 * noise(p * 4.0)), cos(uTime * 3.6 + 14.0 * noise(p * 4.0 + 9.0)));
  p += 0.0115 * uParams[1] * gust * (sway + flutter);
  p += way * 0.03 * sin(uTime * 0.17);

  float lit = texture(uPicture, p / frame + 0.5).r;
  fragment = uParams[0] > 0.5 ? vec4(lit) : vec4(0.0, 0.0, 0.0, 1.0 - lit);
}
`

/** @param blend How the effect mixes with what is under it. */
export const effectSource = (program: VfxProgram, blend: VfxBlend) => `${TOOLS}${EFFECTS[program]}${effectMain(blend)}`
export const SHADE_SOURCE = SHADE
