import { AbsoluteFill, Img, staticFile } from 'remotion'
import { crisp, Face, Screen, Slab } from './Slab.jsx'
import { clamp, DIM, EASE, LENS, mix, poseAt, rotate, smooth } from './space.js'

const World = ({ children, filter, group }) => (
  <AbsoluteFill style={{ filter, perspective: LENS, perspectiveOrigin: '50% 50%' }}>
    <div style={{ position: 'absolute', left: 960, top: 540, width: 0, height: 0, transformStyle: 'preserve-3d', transform: group && `translate3d(${group.x}px, ${group.y}px, ${group.z}px) rotateX(${group.rx}deg) rotateY(${group.ry}deg) rotateZ(${group.rz}deg)` }}>{children}</div>
  </AbsoluteFill>
)

/** Respira siempre un poco: nada se queda clavado. */
const alive = (pose, f, calm) => ({ ...pose, rx: pose.rx + Math.sin(f / 47) * 1.3 * calm, ry: pose.ry + Math.sin(f / 61 + 1) * 2.6 * calm, y: pose.y + Math.sin(f / 53 + 2) * 7 * calm })

/** Estela de los movimientos rápidos, en la dirección en la que se va. */
function Streak({ id, x, y }) {
  return <svg width="0" height="0" style={{ position: 'absolute' }}><filter id={id} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB"><feGaussianBlur stdDeviation={`${x.toFixed(2)} ${y.toFixed(2)}`} /></filter></svg>
}

function Lift({ item, run, film, f, pose }) {
  const d = DIM[run.device], { box } = item, { beat } = film
  const rise = EASE.glide((f - item.f) / (beat * 1.35)), back = item.last ? 0 : EASE.glide((f - item.stop + beat * 0.75) / (beat * 1.1))
  const gone = item.last ? EASE.salida((f - item.stop + beat * 0.3) / (beat * 0.6)) : 0, k = rise * (1 - back)
  const p = rotate({ x: (box.x + box.w / 2 - d.w / 2) * pose.s, y: (d.top + box.y + box.h / 2 - d.h / 2) * pose.s, z: (d.deep / 2 + 1.5) * pose.s }, pose)
  const near = ((pose.ry % 360) + 540) % 360 - 180, sway = Math.sin(f / 40 + item.stop) * 1.6 * k
  const at = {
    x: mix(pose.x + p.x, item.to.x, k), y: mix(pose.y + p.y, item.to.y, k) - gone * 1100 + Math.sin(f / 44 + item.to.y) * 5 * k, z: mix(pose.z + p.z, item.to.z, k) + Math.sin(Math.PI * clamp(k)) * 160,
    rx: mix(pose.rx, item.to.rx, k) + sway - gone * 30, ry: mix(near, item.to.ry, k) + sway, rz: mix(pose.rz, item.to.rz, k), s: mix(pose.s, item.to.s, k),
  }
  return (
    <div style={{ position: 'absolute', left: -box.w / 2, top: -box.h / 2, width: box.w, height: box.h, transformStyle: 'preserve-3d', transform: `translate3d(${at.x}px, ${at.y}px, ${at.z}px) rotateX(${at.rx}deg) rotateY(${at.ry}deg) rotateZ(${at.rz}deg) scale3d(${at.s}, ${at.s}, 1)` }}>
    <Face w={box.w} h={box.h} k={crisp(at.s)} style={{ borderRadius: Math.max(item.radius, 14 * k), overflow: 'hidden', background: '#fff', opacity: smooth((f - item.f) / 3) * (1 - smooth((back - 0.94) / 0.06)) * (1 - gone), boxShadow: `0 ${26 * k * crisp(at.s)}px ${46 * k * crisp(at.s)}px -${6 * k * crisp(at.s)}px rgba(3,14,26,${0.42 * k}), 0 ${5 * k * crisp(at.s)}px ${12 * k * crisp(at.s)}px rgba(3,14,26,${0.16 * k})` }}>
      <Img src={staticFile(item.file)} style={{ width: '100%', height: '100%', display: 'block' }} />
      <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(112deg, #ffffff00 ${k * 190 - 50}%, #ffffff8c ${k * 190 - 28}%, #ffffff00 ${k * 190 - 6}%)` }} />
    </Face>
    </div>
  )
}

function Crowd({ item, run, film, f }) {
  const { beat } = film
  const k = EASE.land((f - item.f) / (beat * 2.2)) * (1 - EASE.glide((f - item.end + beat * 0.8) / (beat * 1.1)))
  if (f < item.f || f > item.end + 4 || (k <= 0.001 && f > item.f + 10)) return null
  const pose = { rx: 0, rz: 0, x: mix(item.a.x, item.z.x, k), y: mix(item.a.y, item.z.y, k) + item.drift * (f - item.f || 0) * (item.drift ? 1 : 0), z: mix(item.a.z, item.z.z, k), ry: mix(item.a.ry, item.z.ry, k), s: mix(item.a.s, item.z.s, k) }
  if (Number.isNaN(pose.y)) pose.y = mix(item.a.y, item.z.y, k)
  return <Slab device={run.device} pose={pose} plain={item.dim} shade={item.dim ? 0 : 0.34} dim={item.dim ? 0.3 * k : 0}><Screen screens={[{ ...item, f: 0, how: 'corte' }]} film={film} f={f} d={DIM[run.device]} /></Slab>
}

export function Run({ run, film, f }) {
  if (f < run.from || f > run.to) return null
  const at = (g) => poseAt(run.keys, g)
  const close = at(f).s > 2.9 ? 0.2 : 1, pose = alive(at(f), f, close * smooth((f - run.from) / 60)), a = at(f - 0.5), z = at(f + 0.5)
  const grow = Math.abs(z.s - a.s) / pose.s * 300
  const x = clamp(Math.abs(z.x - a.x) * 0.24 + Math.abs(z.ry - a.ry) * 0.75 + grow * 0.2 - 1, 0, 26), y = clamp(Math.abs(z.y - a.y) * 0.24 + Math.abs(z.rx - a.rx) * 0.5 + grow * 0.2 - 1, 0, 30)
  const group = run.tilt.length ? poseAt([{ f: -1, dur: 1, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, ...run.tilt], f) : undefined
  const lifts = run.lifts.filter((l) => f >= l.f && f < l.stop + film.beat * 0.6)
  const away = Math.max(0, ...lifts.map((l) => smooth((f - l.f - 6) / 26) * (l.last ? 1 : 1 - smooth((f - l.stop + film.beat * 0.7) / 24))))
  const blur = away * 7, id = 'estela-' + run.from, bare = run.screens.findLast((s) => s.f <= f)?.type === 'splash' && pose.s > (run.device === 'móvil' ? 5 : 1.45)
  const streak = x + y > 0.8
  return (
    <>
      {streak && <Streak id={id} x={x} y={y} />}
      <World group={group} filter={[streak && `url(#${id})`, blur > 0.2 && `blur(${blur}px)`].filter(Boolean).join(' ') || undefined}>
        {run.crowd.map((c, i) => <Crowd key={i} item={c} run={run} film={film} f={f} />)}
        <Slab device={run.device} pose={pose} bare={bare}><Screen screens={run.screens} touches={run.touches} film={film} f={f} d={DIM[run.device]} /></Slab>
      </World>
      {lifts.length > 0 && <World>{lifts.map((l, i) => <Lift key={l.file + i} item={l} run={run} film={film} f={f} pose={pose} />)}</World>}
    </>
  )
}
