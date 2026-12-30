import { useCurrentFrame, useVideoConfig } from 'remotion'
import { out, smooth } from './motion.js'

export function Captions({ film }) {
  const { fps } = useVideoConfig()
  const t = useCurrentFrame() / fps
  const line = film.lines.find((l) => t >= l.start - 0.12 && t < l.end)
  if (!line) return null
  const show = Math.min(out((t - line.start + 0.12) / 0.22), smooth((line.end - t) / 0.12))
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 44, display: 'flex', justifyContent: 'center' }}>
      <div style={{ padding: '13px 30px 15px', borderRadius: 22, background: '#050c0dd1', boxShadow: '0 14px 50px #0007, inset 0 0 0 1.5px #ffffff1c', fontSize: 38, fontWeight: 600, letterSpacing: '-0.012em', lineHeight: 1.2, whiteSpace: 'nowrap', opacity: show, transform: `translateY(${(1 - show) * 14}px)` }}>
        {line.words.map((w, i) => {
          const said = t >= w.start - 0.04, now = said && t < (line.words[i + 1]?.start ?? line.end) - 0.04
          return <span key={i} style={{ color: now ? film.theme.accent : said ? '#fff' : '#ffffff80' }}>{w.text}{i < line.words.length - 1 ? ' ' : ''}</span>
        })}
      </div>
    </div>
  )
}
