// Fondos del catálogo local. La serie mantiene la gama del producto y cambia
// de material y encuadre sin depender del fondo por defecto de la plantilla.
export function artDirection(hue, order, direction, background) {
  const warm = hue < 65 || hue >= 330
  const palette = warm
    ? ['desktop-25', 'abstract-18', 'glass-7', 'desktop-21', 'glass-2', 'abstract-17']
    : hue < 165
      ? ['desktop-26', 'glass-10', 'abstract-15', 'desktop-23', 'desktop-5', 'abstract-31']
      : hue < 235
        ? ['desktop-29', 'glass-4', 'abstract-14', 'desktop-20', 'abstract-34', 'desktop-31']
        : ['desktop-14', 'glass-12', 'abstract-16', 'desktop-33', 'glass-9', 'abstract-30']
  const index = (order - 1) % palette.length
  return {
    direction: direction ?? ['estudio', 'profundidad', 'luz'][index % 3],
    background: background && !background.startsWith('solid-') ? background : palette[index],
    reverse: index % 2 === 0,
  }
}

// Una composición debe poder leerse incluso en la ficha horizontal.
export function composition(intent, devices) {
  const n = devices.length
  const phones = devices.filter((d) => d === 'móvil').length
  if (intent === 'secuencia' && (phones !== n || n < 2))
    throw Error('Una secuencia requiere dos o tres vistas de móvil en orden.')
  if (n === 1) {
    if (phones) return intent === 'portada' ? 'showcase-angled' : 'showcase-iphone'
    return intent === 'portada' ? 'desktop-browser-light' : 'showcase-card'
  }
  if (n === 2 && phones === 0) return 'desktop-browser-light'
  if (n === 2 && phones === 1) return 'combo-laptop-phone'
  if (n === 2 && phones === 2) return 'shadow-duo'
  if (n === 3 && phones === 3) return 'shadow-trio'
  throw Error('Usa una o dos pantallas de ordenador, un ordenador con un móvil o hasta tres móviles.')
}

// Buscamos el acento entre los píxeles saturados. Una interfaz casi blanca
// conserva así los colores de sus botones, enlaces e indicadores.
export function accentHue(rgb) {
  const bins = new Float64Array(36)
  for (let i = 0; i < rgb.length; i += 3) {
    const r = rgb[i],
      g = rgb[i + 1],
      b = rgb[i + 2]
    const hi = Math.max(r, g, b),
      diff = hi - Math.min(r, g, b)
    if (diff < 36 || hi < 65) continue
    const h = hi === r ? (g - b) / diff : hi === g ? 2 + (b - r) / diff : 4 + (r - g) / diff
    const bin = Math.round((h + 6) * 6) % 36
    bins[bin] += diff * (bin <= 1 || bin >= 35 ? 0.35 : 1)
  }
  const max = Math.max(...bins)
  return max ? bins.indexOf(max) * 10 : 195
}
export function tones(hue, style) {
  function hex(offset, s, l) {
    const h = (hue + offset + 360) % 360
    const a = s * Math.min(l, 1 - l)
    return (
      '#' +
      [0, 8, 4]
        .map((n) => {
          const k = (n + h / 30) % 12
          return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
            .toString(16)
            .padStart(2, '0')
        })
        .join('')
    )
  }
  if (style === 'luz') return [hex(-16, 0.32, 0.72), hex(-28, 0.5, 0.92), hex(8, 0.46, 0.66), hex(20, 0.35, 0.48)]
  if (style === 'estudio')
    return [hex(28, 0.58, 0.11), hex(8, 0.7, 0.21), hex(-18, 0.75, 0.54), hex(16, 0.85, 0.39)]
  return [hex(20, 0.72, 0.1), hex(6, 0.83, 0.2), hex(12, 0.86, 0.38), hex(-14, 0.75, 0.56)]
}
