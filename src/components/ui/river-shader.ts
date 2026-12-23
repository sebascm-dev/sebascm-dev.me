// Shader del río: lee la textura de campo (ver river-geometry.ts) y pinta agua con corriente, espuma
// y orillas erosionadas (playa, talud y tierra desmoronada). Durante la aparición, `uFront` marca hasta
// dónde ha llegado el agua: por delante el suelo se agrieta y por detrás el cauce se ensancha y se aclara.
// Se dibuja a baja resolución y se amplía sin suavizado (pixel-art).

import { RIVER_BEND_SCALE, RIVER_RATIO_SCALE } from './river-geometry'

export const RIVER_MAX_RIPPLES = 8

export const RIVER_VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  // La fila 0 de la textura es la parte de arriba del Hero
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

export const RIVER_FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 vUv;
uniform sampler2D uField;
uniform vec2 uSize;
uniform float uTime;
// Boca que da al prado: distancia y media longitud (0 = no hay), y normal tierra adentro
uniform vec4 uMouth;
uniform vec2 uMouthAt;
// Avance del frente y su velocidad, en píxeles de arte (y por segundo)
uniform float uFront;
uniform float uPace;
// Cuánto de noche es (0..1): en el móvil la luz se aplica aquí, porque un filtro CSS saldría caro
uniform float uNight;
// Distancia recorrida a la que empieza el mar (0 = no hay)
uniform float uSea;
// x, y (píxeles de arte), instante de inicio y fuerza
uniform vec4 uRipples[${RIVER_MAX_RIPPLES}];

float hash(vec2 p) {
  return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// Distancia al borde de la celda más cercana (Voronoi): dibuja la red del fondo
float cells(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float first = 8.0;
  float second = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 point = g + vec2(hash(i + g), hash(i + g + 17.0)) - f;
      float d = dot(point, point);
      if (d < first) {
        second = first;
        first = d;
      } else if (d < second) {
        second = d;
      }
    }
  }
  return sqrt(second) - sqrt(first);
}

// Terrones: x = distancia a la grieta más cercana, y = distancia al centro, z = azar propio del terrón
vec3 clods(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float first = 8.0;
  float second = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 point = g + vec2(hash(i + g + 5.0), hash(i + g + 31.0)) - f;
      float d = dot(point, point);
      if (d < first) {
        second = first;
        first = d;
        id = hash(i + g + 71.0);
      } else if (d < second) {
        second = d;
      }
    }
  }
  return vec3(sqrt(second) - sqrt(first), sqrt(first), id);
}

float ratioAt(vec2 px) {
  vec4 field = texture2D(uField, (px + 0.5) / uSize);
  return field.a < 0.004 ? 2.3 : field.b * 255.0 / ${RIVER_RATIO_SCALE}.0;
}

// Cuánto mira la orilla hacia la luz, que entra por arriba a la izquierda (1 = soleada, -1 = en sombra)
float bankLight(vec2 px) {
  vec2 outward = vec2(
    ratioAt(px + vec2(2.0, 0.0)) - ratioAt(px - vec2(2.0, 0.0)),
    ratioAt(px + vec2(0.0, 2.0)) - ratioAt(px - vec2(0.0, 2.0))
  );
  return dot(outward, vec2(0.45, 0.89)) / max(length(outward), 0.001);
}

vec3 waterColor(vec2 px, float along, float ratio, float edge, float mouth, float sea) {
  // Colores medidos en los píxeles de pond.webp según la distancia a la orilla
  float dither = (mod(px.x + px.y, 2.0) - 0.5) * 0.09;
  float depth = edge + dither;
  vec3 color = vec3(0.137, 0.376, 0.443);              // rgb(35,96,113), centro más hondo
  if (depth > 0.18) color = vec3(0.145, 0.424, 0.459); // rgb(37,108,117)
  if (depth > 0.34) color = vec3(0.163, 0.490, 0.486); // rgb(42,125,124)
  if (depth > 0.60) color = vec3(0.204, 0.529, 0.522); // rgb(52,135,133)
  if (depth > 0.80) color = vec3(0.322, 0.643, 0.600); // rgb(82,164,153)

  if (sea > 0.5 && ratio + dither < 0.07) color = vec3(0.110, 0.322, 0.408); // mar adentro

  // La misma red de celdas que se ve en el fondo del lago, con un ligero vaivén
  vec2 warp = vec2(noise(px * 0.08 + uTime * 0.25), noise(px * 0.08 - uTime * 0.2)) * 4.0;
  if (cells((px + warp) / 13.0) < 0.085 && edge < 0.86) color += vec3(0.045, 0.085, 0.07);

  // Corriente: vetas que avanzan río abajo, más deprisa por el centro
  float speed = 17.0 - ratio * 7.0;
  float flow = along - uTime * speed;
  // En mar abierto no hay orilla que sirva de referencia: manda la posición
  float lane = ratio < 0.005 ? px.x * 0.03 : ratio;
  float streak = noise(vec2(flow * 0.14, lane * 9.0));
  if (streak > 0.8 && edge < 0.8) color += vec3(0.06, 0.11, 0.09);

  // Destellos sueltos que parpadean; en mar abierto no, que ahí va escrito el pie
  vec2 cell = vec2(floor(flow / 3.0), floor(lane * 11.0));
  if (hash(cell) > 0.988 && (sea < 0.5 || ratio > 0.1) && sin(uTime * 3.0 + hash(cell.yx) * 40.0) > 0.35) {
    color = vec3(0.80, 0.97, 0.94);
  }

  // Espuma que lame la orilla
  float lap = noise(vec2((along - uTime * 6.0) * 0.17, uTime * 0.7));
  if (edge > 0.91 - lap * 0.09 && mouth < 0.3) color = vec3(0.69, 0.87, 0.82);

  // Olas que van hacia la playa y se deshacen al llegar
  if (sea > 0.5 && ratio > 0.1) {
    float crest = fract(ratio * 1.9 - uTime * 0.11 + (noise(vec2(px.x * 0.035, uTime * 0.12)) - 0.5) * 0.7);
    if (crest < 0.035 + ratio * 0.05 && noise(vec2(px.x * 0.16, ratio * 6.0 + uTime * 0.2)) > 0.36) color = mix(color, vec3(0.69, 0.87, 0.82), 0.45 + ratio * 0.5);
  }

  // En la boca no rompe: el fondo de arena va asomando en escalones tramados
  if (mouth > 0.0) {
    float shallow = smoothstep(0.30, 1.0, edge) * mouth + (mod(px.x + px.y, 2.0) - 0.5) * 0.13;
    shallow = clamp(floor(shallow * 6.0) / 6.0, 0.0, 1.0);
    color = mix(color, mix(vec3(0.36, 0.63, 0.56), vec3(0.62, 0.63, 0.46), shallow), shallow * 0.82);
  }

  for (int i = 0; i < ${RIVER_MAX_RIPPLES}; i++) {
    vec4 ripple = uRipples[i];
    float age = uTime - ripple.z;
    if (ripple.w <= 0.0 || age < 0.0 || age > 1.4) continue;
    float ring = abs(distance(px, ripple.xy) - (3.0 + age * 22.0));
    if (ring < 1.0) color = mix(color, vec3(0.82, 0.97, 0.96), ripple.w * (1.0 - age / 1.4));
  }
  return color;
}

// Agua cargada de tierra justo detrás del frente, con la espuma sucia que empuja por delante
vec3 muddyWater(vec3 color, vec2 px, float along, float ratio, float behind) {
  float silt = exp(-behind / (uPace * 0.42)) * 1.35;
  float swirl = noise(vec2((along - uTime * uPace * 0.8) * 0.09, ratio * 5.0) + px * 0.05);
  silt += (swirl - 0.5) * 0.5 * min(1.0, silt * 2.0);
  // En escalones con tramado, para que el aclarado sea pixel-art y no un degradado
  silt += (mod(px.x + px.y, 2.0) - 0.5) * 0.14;
  silt = clamp(floor(silt * 5.0) / 5.0, 0.0, 0.92);
  vec3 mud = swirl > 0.62 ? vec3(0.54, 0.41, 0.27) : swirl > 0.36 ? vec3(0.43, 0.32, 0.205) : vec3(0.33, 0.24, 0.155);
  color = mix(color, mud, silt);

  float crest = 3.0 + noise(px * 0.22 + uTime * 5.0) * 6.0;
  float froth = noise(px * 0.3 - uTime * 4.0) - behind / (uPace * 0.13);
  if (behind < crest) return vec3(0.90, 0.88, 0.78);
  if (froth > 0.42) return vec3(0.74, 0.68, 0.54);
  return color;
}

// La misma luz que sceneFilter() da en CSS al estanque y a las orillas: brillo, saturación y tono
vec3 nightfall(vec3 color) {
  color *= 1.0 - uNight * 0.45;
  float gray = dot(color, vec3(0.213, 0.715, 0.072));
  color = mix(vec3(gray), color, 1.0 - uNight * 0.3);
  float turn = radians(uNight * 7.0);
  vec3 shift = vec3(
    dot(color, vec3(-0.213, -0.715, 0.928)),
    dot(color, vec3(0.143, 0.140, -0.283)),
    dot(color, vec3(-0.787, 0.715, 0.072))
  );
  return clamp(vec3(gray) + (color - gray) * cos(turn) + shift * sin(turn), 0.0, 1.0);
}

void paint() {
  vec4 field = texture2D(uField, vUv);
  if (field.a < 0.004) discard;

  vec2 px = floor(vUv * uSize);
  float along = floor(field.r * 255.0 + 0.5) * 256.0 + floor(field.g * 255.0 + 0.5);
  float ratio = field.b * 255.0 / ${RIVER_RATIO_SCALE}.0;
  // Al salir del estanque la orilla es la de su dibujo; la erosión crece poco a poco
  float wild = smoothstep(22.0, 75.0, along);
  float sea = uSea > 0.0 ? smoothstep(uSea - 4.0, uSea + 26.0, along) : 0.0;
  float bend = (field.a * 255.0 - 128.0) / ${RIVER_BEND_SCALE}.0 * wild;
  float outer = max(bend, 0.0);
  float inner = max(-bend, 0.0);

  // Orillas irregulares; en la exterior de las curvas el agua muerde un poco más
  float edge = ratio + (noise(px * 0.09) - 0.5) * 0.24 + (noise(px * 0.31) - 0.5) * 0.1;
  edge += inner * 0.05 - outer * 0.09;

  // El mar va y viene por la arena
  edge += sea * 0.09 * sin(uTime * 0.8 + noise(vec2(px.x * 0.03, 2.0)) * 6.0);

  // La boca abre una caleta en la orilla de arriba: el agua sube un poco por la arena, con un vaivén lento
  float mouth = 0.0;
  if (uMouth.y > 0.0 && dot(px - uMouthAt, uMouth.zw) > 0.0) {
    float span = abs(along - uMouth.x) / uMouth.y + (noise(px * 0.13 + 5.0) - 0.5) * 0.34;
    mouth = 1.0 - smoothstep(0.62, 1.12, span);
    edge -= mouth * (0.24 + 0.035 * sin(uTime * 0.9 + noise(px * 0.05) * 5.0));
  }

  // Distancia por detrás (>0) o por delante (<0) del frente: una lengua con dedos que buscan camino
  float flank = min(ratio, 1.0);
  float behind = uFront - along - flank * flank * 9.0 + (noise(px * 0.12) - 0.5) * 24.0;

  if (behind < 0.0) {
    // Suelo intacto que se agrieta y, terrón a terrón, se hunde justo antes de que llegue el agua
    float zone = -behind / clamp(uPace * 0.26, 18.0, 90.0);
    if (zone > 1.0 || edge > 1.75 - zone * 0.5) discard;
    vec3 clod = clods(px / 7.5);
    if (clod.z < zone * 1.15 - 0.12) discard;
    bool crack = clod.x < 0.1 + (1.0 - zone) * 0.16;
    vec3 soil = clod.z > 0.6 ? vec3(0.40, 0.29, 0.185) : vec3(0.315, 0.225, 0.142);
    soil *= 1.0 - zone * 0.55;
    if (hash(px) > 0.86) soil *= 1.35;
    // Al hundirse, el terrón encoge y deja ver el hoyo
    float sink = clamp((0.42 - zone) * 2.6 + clod.z * 0.3, 0.0, 1.0);
    if (crack || clod.y > 0.75 - sink * 0.42) soil = vec3(0.075, 0.052, 0.036);
    gl_FragColor = vec4(soil, 1.0);
    return;
  }

  // El cauce nace estrecho y se ensancha desmoronando sus orillas
  edge /= mix(0.66, 1.0, smoothstep(0.0, uPace * 0.5, behind));
  float settled = smoothstep(uPace * 0.12, uPace * 0.85, behind);

  if (edge < 1.0) {
    vec3 water = waterColor(px, along, ratio, edge, mouth, sea);
    if (behind < uPace * 1.3) water = muddyWater(water, px, along, ratio, behind);
    gl_FragColor = vec4(water, 1.0);
    return;
  }

  // Perfil de la orilla, del agua hacia fuera: playa, talud y tierra resquebrajada
  float beach = (0.25 + inner * 0.30 - outer * 0.17) * mix(0.25, 1.0, settled);
  float slump = smoothstep(0.52, 0.72, noise(px * 0.06 + 40.0));
  float wall = (0.25 + outer * 0.30 - inner * 0.14 + slump * 0.18) * wild;
  // En la boca no hay talud: la playa se ensancha y empalma con la arena del terreno
  wall *= 1.0 - mouth;
  beach = mix(beach, 0.34 * settled, mouth);
  // En la costa tampoco: arena ancha
  wall *= 1.0 - sea;
  beach += sea * 0.42 * settled;
  float jag = ((noise(px * 0.17 + 9.0) - 0.5) * 0.24 + (hash(floor(px / 3.0)) - 0.5) * 0.12) * wild;
  float foot = 1.0 + beach + jag * 0.35;
  float lip = foot + wall + jag * 0.65;
  float light = bankLight(px);
  vec3 color;

  if (edge < foot) {
    float grain = hash(px);
    color = edge < 1.09 ? vec3(0.50, 0.49, 0.36) : grain > 0.82 ? vec3(0.66, 0.54, 0.37) : vec3(0.78, 0.66, 0.45);
    // Sedimento de la orilla interior: cordones de limo que dejó cada crecida, y algún guijarro
    if (inner > 0.25 && edge > 1.12) {
      if (fract((edge + noise(px * 0.1) * 0.12) * 7.0) < 0.3) color = vec3(0.63, 0.51, 0.34);
      if (hash(floor(px / 2.0) + 3.0) > 0.965) color = vec3(0.44, 0.41, 0.37);
    }
    // Arena húmeda de la boca: se oscurece hacia el agua en franjas irregulares
    if (mouth > 0.3) {
      float damp = edge + (noise(px * 0.16) - 0.5) * 0.14 + (mod(px.x + px.y, 2.0) - 0.5) * 0.05;
      color = damp < 1.07 ? vec3(0.545, 0.475, 0.335) : damp < 1.17 ? vec3(0.62, 0.52, 0.355) : grain > 0.9 ? vec3(0.66, 0.54, 0.37) : damp < 1.27 ? vec3(0.72, 0.60, 0.41) : vec3(0.78, 0.66, 0.45);
    }
    // Recién abierta es barro; después se seca y queda arena
    color = mix(vec3(0.34, 0.25, 0.165) * (0.85 + grain * 0.3), color, floor(settled * 4.0 + grain * 0.9) / 4.0 > 0.75 ? 1.0 : settled * 0.6);
    // Sombra que arroja el talud sobre la playa
    if (light < -0.15 && mouth < 0.5 && edge > foot - 0.1 * wild) color *= 0.52;
  } else if (mouth > 0.55) {
    discard;
  } else if (edge < lip) {
    // Talud: base en sombra, estratos de tierra y canto superior que recibe la luz
    float height = (edge - foot) / max(lip - foot, 0.01);
    float strata = height + (noise(px * 0.2) - 0.5) * 0.35;
    if (light > 0.1) {
      color = strata < 0.3 ? vec3(0.27, 0.185, 0.115) : strata < 0.66 ? vec3(0.39, 0.275, 0.17) : vec3(0.49, 0.36, 0.225);
    } else {
      color = strata < 0.55 ? vec3(0.115, 0.078, 0.052) : vec3(0.20, 0.138, 0.088);
    }
    if (hash(px + 11.0) > 0.88) color *= 1.28;
    if (edge > lip - 0.075) color = light > 0.1 ? vec3(0.60, 0.455, 0.29) : vec3(0.44, 0.32, 0.205);
  } else {
    // Tierra de arriba: terrones agrietados que se pierden en el fondo de la página
    float fade = (edge - lip) / (0.16 + (0.22 + outer * 0.12) * wild);
    if (sea > 0.5) {
      // La arena se deshace en granos sueltos hacia tierra
      if (fade > 1.0 || hash(px) * 0.85 + noise(px * 0.15) * 0.3 < fade) discard;
      color = (hash(px + 7.0) > 0.7 ? vec3(0.66, 0.54, 0.37) : vec3(0.55, 0.44, 0.30)) * (1.0 - fade * 0.45);
      gl_FragColor = vec4(color, 1.0);
      return;
    }
    vec3 clod = clods(px / 6.0);
    if (fade > 1.0 || clod.z * 0.75 + hash(px * 1.7) * 0.3 < fade) discard;
    color = clod.x < 0.13 ? vec3(0.062, 0.048, 0.037) : vec3(0.25, 0.182, 0.118) * (1.0 - fade * 0.45);
    if (hash(px) > 0.9) color *= 1.3;
  }

  gl_FragColor = vec4(color, 1.0);
}

void main() {
  paint();
  // Al final y para todo: agua, mar y orilla se oscurecen igual
  if (uNight > 0.0) gl_FragColor.rgb = nightfall(gl_FragColor.rgb);
}
`
