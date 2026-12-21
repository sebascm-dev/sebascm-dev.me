// Cada perfil tiene un punto de inicio y tres curvas Bézier enlazadas.
type Ridge = readonly [
  number, number,
  number, number, number, number, number, number,
  number, number, number, number,
  number, number, number, number,
]

const ridges: Ridge[] = [
  [-30, 395, 105, 405, 176, 325, 280, 373, 432, 505, 541, 372, 727, 209, 850, 240],
  [-30, 455, 101, 382, 151, 423, 266, 469, 460, 565, 590, 468, 748, 387, 850, 388],
  [-30, 607, 117, 583, 156, 451, 308, 512, 500, 692, 660, 594, 761, 520, 850, 510],
  [-30, 744, 134, 640, 234, 806, 396, 739, 565, 625, 680, 646, 761, 680, 850, 711],
  [-30, 901, 195, 857, 273, 903, 436, 865, 596, 788, 705, 800, 800, 812, 850, 828],
]

function curve(points: readonly number[]) {
  return `M${points.slice(0, 2)} C${points.slice(2, 8)} S${points.slice(8)}`
}

export default function Landscape() {
  return (
    <svg aria-hidden="true" viewBox="0 0 800 1000" preserveAspectRatio="none"
      className="absolute inset-x-0 top-[9%] h-[115%] w-full md:inset-0 md:h-full">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#061114" />
          <stop offset="0.45" stopColor="#12373c" />
          <stop offset="1" stopColor="#061114" />
        </linearGradient>
      </defs>
      <rect width="800" height="1000" fill="url(#sky)" />
      {ridges.slice(0, -1).map((ridge, layer) => (
        <g key={layer}>
          <path d={curve(ridge) + ' V1000 H-30 Z'} fill="#061114" />
          {Array.from({ length: 32 }, (_, index) => {
            const t = index / 32
            const points = ridge.map((value, i) => Math.round(value * (1 - t) + ridges[layer + 1][i] * t))
            return (
              <path key={index} d={curve(points)}
                fill="none" stroke="#79e6eb" strokeWidth="0.85" vectorEffect="non-scaling-stroke"
                opacity={(1 - t) ** 1.4 * [0.35, 0.6, 0.9, 0.42][layer]} />
            )
          })}
        </g>
      ))}
    </svg>
  )
}
