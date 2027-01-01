import { clamp, EASE, mix, smooth } from './space.js'

const PLACES = {
  centro: { left: 110, right: 110, top: 0, bottom: 0, align: 'center', justify: 'center' },
  izquierda: { left: 120, width: 800, top: 0, bottom: 0, align: 'left', justify: 'center' },
  derecha: { right: 60, width: 800, top: 0, bottom: 0, align: 'left', justify: 'center' },
  arriba: { left: 110, right: 110, top: 76, align: 'center', justify: 'flex-start' },
  entre: { left: 440, right: 440, top: 560, align: 'center', justify: 'flex-start' },
  cierre: { left: 110, right: 110, top: 560, align: 'center', justify: 'flex-start' },
}

/** «Elige *qué necesitas*» → palabras, con las que van en color marcadas. */
function parse(text) {
  let strong = false
  return text.split(/\s+/).map((raw) => {
    if (raw.startsWith('*')) strong = true
    const word = { text: raw.replace(/\*/g, ''), strong }
    if (/\*[.,;:!?…]*$/.test(raw) && raw !== '*') strong = false
    return word
  })
}

/** Rótulo que entra palabra a palabra, enfocándose, y se va de un soplo. */
export function Line({ line, film, f }) {
  if (f < line.at[0] - 2 || f > line.end + 14) return null
  const place = PLACES[line.place], words = parse(line.text), { theme } = film
  const ink = line.dark ? '#ffffff' : theme.ink
  const longest = Math.max(...words.map((w) => w.text.length)), room = place.width ?? 1700
  const length = words.reduce((n, w) => n + w.text.length + 1, 0)
  // Al lado del aparato, cuanto más corto es el rótulo, más grande.
  const size = Math.min(place.width ? (length < 14 ? 158 : length < 22 ? 136 : 116) : line.size, (room / longest) * 1.72)
  const drift = (f - line.at[0]) * 0.00022
  return (
    <div style={{ position: 'absolute', ...place, display: 'flex', flexDirection: 'column', justifyContent: place.justify, textAlign: place.align }}>
      <div style={{ fontSize: size, lineHeight: 1.02, letterSpacing: '-0.052em', textWrap: 'balance', transform: `scale(${1 + drift})`, transformOrigin: place.align === 'center' ? '50% 50%' : '0 50%' }}>
        {words.map((w, i) => {
          const k = (f - line.at[i]) / 30, e = EASE.land(k), gone = EASE.salida((f - line.end + 9 - i * 0.8) / 14)
          const blur = (1 - e) * 20 + gone * 16
          const tint = smooth((f - line.at[i] - 4) / 34)
          // Cada palabra llega teñida del color de la marca y se asienta en tinta.
          const fill = w.strong
            ? line.dark ? `linear-gradient(96deg, #fff, ${theme.soft} 130%)` : `linear-gradient(96deg, ${theme.accent}, ${theme.deep} 150%)`
            : `linear-gradient(96deg, ${ink} ${tint * 190 - 90}%, ${line.dark ? theme.soft : theme.accent} ${tint * 190 + 20}%)`
          return (
            <span key={i} style={{ display: 'inline-block', marginRight: '0.235em', padding: '0.06em 0.05em 0.14em', marginLeft: '-0.05em', marginBottom: '-0.12em', fontWeight: w.strong ? 720 : 560, opacity: smooth(k * 2.6) * (1 - gone), filter: blur > 0.3 ? `blur(${blur}px)` : undefined, transform: `translateY(${(1 - e) * 0.5 - gone * 0.4}em) scale(${mix(1.14, 1, e)})`, backgroundImage: fill, backgroundClip: 'text', WebkitBackgroundClip: 'text', color: 'transparent' }}>
              {w.text}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/** Palabra enorme detrás del aparato. */
export function Giant({ word, f, from, end, color, size, blurIn = true }) {
  const k = clamp((f - from) / 40), e = EASE.land(k), gone = EASE.salida((f - end + 10) / 14)
  const fit = size ?? Math.min(620, 1840 / (word.length * 0.58))
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
      <div style={{ fontSize: fit, fontWeight: 800, letterSpacing: '-0.06em', lineHeight: 1, whiteSpace: 'nowrap', color, opacity: smooth(k * 4) * (1 - gone), filter: blurIn && e < 0.98 ? `blur(${(1 - e) * 26}px)` : undefined, transform: `scale(${mix(1.3, 1, e) + (f - from) * 0.0004 + gone * 0.2})` }}>{word}</div>
    </div>
  )
}
