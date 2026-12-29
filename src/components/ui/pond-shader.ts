// Shaders GLSL y constantes geométricas del estanque.
// Módulo puro (sin React ni DOM): reutilizable directamente luego en Three.js / R3F
// como ShaderMaterial bajo el pato 3D para mantener la misma agua y estelas interactivas.

export const POND_TEXTURE_SRC = '/images/pond-outlet.webp'
export const POND_MASK_SRC = '/images/pond-mask-outlet.webp'
/**
 * Desagüe por el que nace el río del Hero, en fracciones de la imagen: centro (u, v), algo por dentro
 * del borde para que el estanque tape el empalme, y media anchura relativa al ancho.
 */
export const POND_OUTLET = { u: 650 / 860, v: 0.9, half: 50 / 860 }

/** Relación de aspecto exacta del recorte 860×688 (5:4) */
export const POND_WIDTH = 860
export const POND_HEIGHT = 688

/** Rejilla virtual pixel-art usada por el shader para cuantizar ondas y brillos sin emborronar */
export const POND_PIXEL_GRID: readonly [number, number] = [215, 172]

/** Máximo de ondas interactivas simultáneas (cursor o estela del futuro pato 3D) */
export const POND_MAX_RIPPLES = 6

/** Zona navegable aproximada en UV normalizadas (0..1) del centro profundo del estanque */
export const POND_SWIM_BOUNDS = {
  centerU: 0.5,
  centerV: 0.58,
  radiusU: 0.31,
  radiusV: 0.22,
} as const

export const POND_VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;

  void main() {
    vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`

export const POND_FRAGMENT_SHADER = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  // El color llega y sale multiplicado por su alfa: si no, en Safari de iPhone el borde que se funde
  // con el río brilla y se corta en seco
  uniform sampler2D uPond;
  uniform sampler2D uMask;
  uniform float uTime;
  uniform vec2 uPixelGrid;
  // Cada onda es vec4(u, v, startTime, strength)
  uniform vec4 uRipples[${POND_MAX_RIPPLES}];

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Red suave de cáusticas cuantizada en rejilla pixel-art (velocidad constante, sin cizalla espacial)
  float caustics(vec2 p, float t) {
    vec2 a = p * 10.5 + vec2(t * 0.22, -t * 0.42);
    vec2 b = p * 14.0 + vec2(-t * 0.28, -t * 0.30);
    float w1 = sin(a.x + sin(a.y * 1.25 + t * 0.65));
    float w2 = cos(b.y + sin(b.x * 1.15 - t * 0.45));
    float net = abs(w1 + w2) * 0.5;
    return smoothstep(0.70, 0.96, 1.0 - net);
  }

  void main() {
    vec4 baseSample = texture2D(uPond, vUv);
    if (baseSample.a < 0.01) {
      discard;
    }

    vec3 mask = texture2D(uMask, vUv).rgb;
    float water = mask.r;
    float flow = mask.g;
    float depth = mask.b;

    // Piedras, arena y borde exterior: exactamente los píxeles originales, 0 movimiento
    if (water <= 0.005) {
      gl_FragColor = baseSample;
      return;
    }

    // Coordenada cuantizada a bloques pixel-art para que el movimiento respete la estética
    vec2 qUv = floor(vUv * uPixelGrid) / uPixelGrid;
    vec2 aspect = vec2(1.25, 1.0);

    // 1. Ondulación orgánica del estanque + corriente descendente suave (sin bandas horizontales)
    float streamWave = sin(qUv.y * 22.0 + sin(qUv.x * 16.0 + uTime * 0.6) * 2.2 - uTime * 2.3);
    float basinWaveX = sin(qUv.y * 24.0 + qUv.x * 14.0 - uTime * 1.25);
    float basinWaveY = cos(qUv.x * 28.0 - qUv.y * 12.0 + uTime * 0.95);

    vec2 offset = vec2(
      basinWaveX * 0.0020 + streamWave * flow * 0.0014,
      basinWaveY * 0.0016 + streamWave * flow * 0.0018
    ) * water;

    // 2. Onda ambiental periódica en la desembocadura superior izquierda (donde el arte tiene el anillo)
    float ringHighlight = 0.0;
    vec2 inletCenter = vec2(0.285, 0.305);
    float inletCycle = fract(uTime * 0.26);
    float inletDist = length((qUv - inletCenter) * aspect);
    float inletRadius = inletCycle * 0.16;
    float inletRing = exp(-pow((inletDist - inletRadius) * 48.0, 2.0)) * (1.0 - inletCycle) * smoothstep(0.0, 0.12, inletCycle);
    ringHighlight += inletRing * 0.20 * water;
    vec2 inletDir = normalize(qUv - inletCenter + vec2(0.0001));
    offset += inletDir * inletRing * 0.0024 * water;

    // 3. Ondas interactivas (cursor hoy; estelas del pato 3D mañana)
    for (int i = 0; i < ${POND_MAX_RIPPLES}; i++) {
      vec4 rp = uRipples[i];
      if (rp.w > 0.001) {
        float age = uTime - rp.z;
        if (age >= 0.0 && age < 2.2) {
          float progress = age / 2.2;
          float d = length((qUv - rp.xy) * aspect);
          float radius = progress * 0.26;
          float wave = exp(-pow((d - radius) * 44.0, 2.0)) * (1.0 - progress) * rp.w;
          float trail = exp(-pow((d - max(0.0, radius - 0.032)) * 52.0, 2.0)) * (1.0 - progress) * 0.45 * rp.w;
          vec2 dir = normalize(qUv - rp.xy + vec2(0.0001));
          offset += dir * (wave - trail * 0.5) * 0.0042 * water;
          ringHighlight += (wave + trail) * 0.24 * water;
        }
      }
    }

    // Seguridad de frontera: jamás muestrear un píxel de piedra/arena desde el agua
    vec2 sampleUv = clamp(vUv + offset, 0.0, 1.0);
    float targetWater = texture2D(uMask, sampleUv).r;
    vec2 safeUv = mix(vUv, sampleUv, smoothstep(0.0, 0.35, targetWater));
    vec4 color = texture2D(uPond, safeUv);
    color.rgb /= max(color.a, 0.01);

    // 4. Cáusticas: dos capas con velocidad constante (nunca multiplicar uTime por un gradiente espacial)
    float basinCaustics = caustics(qUv, uTime * 0.65);
    float streamCaustics = caustics(qUv * vec2(1.15, 0.9) + vec2(0.0, -uTime * 0.07), uTime * 0.45);
    float shimmer = basinCaustics * 0.055 * depth + streamCaustics * 0.065 * flow;
    vec3 cyanTint = vec3(0.42, 0.90, 0.97);
    color.rgb += cyanTint * (shimmer + ringHighlight * 0.50);

    // 5. Destellos pixel-art finos (1×1 bloque) sobre la zona profunda
    vec2 cell = floor(vUv * uPixelGrid);
    float rnd = hash21(cell);
    if (rnd > 0.994 && depth > 0.35) {
      float twinkle = pow(0.5 + 0.5 * sin(uTime * (2.0 + fract(rnd * 37.0) * 1.8) + rnd * 62.83), 12.0);
      color.rgb += vec3(0.75, 0.96, 1.0) * twinkle * 0.30 * depth;
    }

    gl_FragColor = vec4(min(color.rgb, 1.0) * baseSample.a, baseSample.a);
  }
`
