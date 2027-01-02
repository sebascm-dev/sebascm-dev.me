'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { IconBrandGithub, IconLock, IconSparkles } from '@tabler/icons-react';
import {
  expandHeroPoints,
  repoActivity,
  scaleActivity,
  yDomainMax,
  type CompactHeroPoints,
  type HeroPoint,
  type ScaledHeroPoint,
} from '@/lib/github/hero';
import RiverSign, { SIGN_HEIGHT, signWidth, spreadSigns } from './RiverSign';
import HeroRiver from './HeroRiver';
import { buildRiverPath, labelDrop, riverHalfWidth, smoothRiverLevels } from './river-geometry';
import { offsetBox } from './scene-measure';
import { sceneReady } from './scene-ready';
import { POND_OUTLET } from './pond-shader';

interface SvgPoint {
  x: number;
  y: number;
}

/** Curva cúbica monótona en X (Fritsch–Carlson / d3.curveMonotoneX): suave y sin pasarse de los datos */
function monotoneXPath(points: SvgPoint[]): string {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  const dx = new Float64Array(n - 1);
  const slopes = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1].x - points[i].x;
    slopes[i] = dx[i] !== 0 ? (points[i + 1].y - points[i].y) / dx[i] : 0;
  }
  const tangents = new Float64Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    if (s0 * s1 <= 0) {
      tangents[i] = 0;
    } else {
      const w0 = 2 * dx[i] + dx[i - 1];
      const w1 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w0 + w1) / (w0 / s0 + w1 / s1);
    }
  }
  let d = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const p0 = points[i];
    const p1 = points[i + 1];
    const cp1x = p0.x + h;
    const cp1y = p0.y + tangents[i] * h;
    const cp2x = p1.x - h;
    const cp2y = p1.y - tangents[i + 1] * h;
    d += `C${cp1x.toFixed(2)},${cp1y.toFixed(2)},${cp2x.toFixed(2)},${cp2y.toFixed(2)},${p1.x.toFixed(2)},${p1.y.toFixed(2)}`;
  }
  return d;
}

function areaPathFrom(points: SvgPoint[], baseY: number): string {
  if (points.length < 2) return '';
  const line = monotoneXPath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line}L${last.x.toFixed(2)},${baseY.toFixed(2)}L${first.x.toFixed(2)},${baseY.toFixed(2)}Z`;
}

/** Max repos listed in the tooltip before collapsing the rest */
const TOOLTIP_REPO_LIMIT = 4;

/** Hueco (px) entre la fila de botones del hero y el techo del gráfico */
const CHART_GAP_BELOW_ACTIONS = 32;
/** Selector de la fila de botones del hero, que marca el techo del gráfico */
const HERO_ACTIONS_SELECTOR = '[data-hero-actions]';

/**
 * Techo del gráfico (px desde arriba del hero): siempre un poco por debajo de los botones.
 * En pantallas bajas la curva simplemente queda más pequeña. null si no se puede medir
 * (se usa el valor por defecto).
 */
export function chartTopFor(actionsBottom: number | null, containerHeight: number): number | null {
  if (actionsBottom == null || containerHeight <= 0) return null;
  return actionsBottom + CHART_GAP_BELOW_ACTIONS;
}

/** Proporción alto/ancho del estanque */
const POND_ASPECT = 0.8;
const PLOT_MARGIN_BOTTOM = 12;

/** Medidas (px, relativas al hero) con las que se traza el cauce */
interface RiverFrame {
  width: number;
  height: number;
  plotTop: number;
  plotWidth: number;
  plotHeight: number;
  mouth: { x: number; y: number; half: number } | null;
}

/** Repos destacados al pasar el ratón por el punto donde se crearon */
export interface RepoHover {
  repos: string[];
  /** Día del punto (creación de los repos) */
  createdOn: string;
}

/** Lo que muestra el tooltip mientras hay repos destacados */
export interface RepoFocus {
  repos: { name: string; isPrivate?: boolean }[];
  createdOn: string;
  /** Commits de esos repos en el último año */
  total: number;
  /** Días con al menos un commit en esos repos */
  activeDays: number;
  /** Commits por semana del año, para las barritas */
  weekly: number[];
}

/** Clases del fundido de las capas del gráfico (curva normal, resaltado y sus puntos) */
const LAYER_FADE = 'transition-opacity duration-200 ease-out';

/** Distancia base (px) entre el punto y su etiqueta; los días alternos suben un escalón más */
const LABEL_OFFSET = 18;
const LABEL_STAGGER = 16;
const LABEL_LINE_HEIGHT = 26;
/** Ancho de un carácter del rótulo (mono de 11 px) y hueco (px) entre el agua y el texto */
const LABEL_SHORE_GAP = 18;

/** Props que Recharts pasa a un dot/shape custom */
interface CustomShapeProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: ScaledHeroPoint;
}

interface RepoMarkerProps extends CustomShapeProps {
  /** Distancia de cada punto a su rótulo; con río se aparta hasta la orilla */
  labelOffsets?: number[];
  /** Cuánto se corre a un lado cada rótulo para no tapar al vecino */
  labelShifts?: number[];
  /** Se llama con los repos del punto al entrar el cursor y con null al salir */
  onHover?: (hover: RepoHover | null) => void;
}

/** Props que Recharts pasa a un tooltip custom, más los datos que necesita la ficha */
interface CustomTooltipProps {
  active?: boolean;
  payload?: { payload: ScaledHeroPoint }[];
  /** Serie completa, para dibujar los 30 días que acaban en el punto */
  series?: ScaledHeroPoint[];
  /** Si hay un repo destacado, el tooltip muestra su ficha en lugar del día */
  focus?: RepoFocus | null;
}

const dayFormatter = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const yearFormatter = new Intl.DateTimeFormat('es-ES', { year: 'numeric', timeZone: 'UTC' });
const weekdayFormatter = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' });
const averageFormatter = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

/** Las fechas son días de calendario: se leen a mediodía UTC para que ninguna zona horaria las mueva */
const toDate = (day: string) => new Date(`${day}T12:00:00Z`);

/** "10 feb 2026" */
function formatDay(day: string): string {
  return `${dayFormatter.format(toDate(day))} ${yearFormatter.format(toDate(day))}`;
}

/** "lun 16 feb 2026" */
function formatWeekday(day: string): string {
  return `${weekdayFormatter.format(toDate(day)).replace('.', '')} ${formatDay(day)}`;
}

/**
 * Punto brillante con el nombre de cada repo, en el día exacto en que se creó (público o privado).
 * Las etiquetas van siempre debajo del punto, dentro del área rellena: el texto del hero
 * queda por encima de la curva y así nunca se pisan. Los días alternos se escalonan.
 */
export const RepoMarker = ({ cx, cy, index = 0, payload, onHover, labelOffsets, labelShifts }: RepoMarkerProps) => {
  if (cx == null || cy == null || !payload?.newRepos.length) return null;

  const names = payload.newRepos;
  const labelTop = cy + (labelOffsets?.[index] ?? LABEL_OFFSET) + (index % 2) * LABEL_STAGGER + 8;

  return (
    <g className="repo-markers">
      {names.map((name, i) => {
        // Si coinciden varios proyectos el mismo día, cada uno tiene su propio destino.
        const x = cx + (i - (names.length - 1) / 2) * 24;
        const signX = x + (labelShifts?.[index] ?? 0);
        // El poste cae recto sobre el tablón; solo se inclina si el tablón se ha tenido que correr
        const reach = signWidth(name) / 2 - 10;
        const poleX = Math.min(Math.max(x, signX - reach), signX + reach);
        const href = payload.repoSites && Object.hasOwn(payload.repoSites, name) ? payload.repoSites[name] : null;
        const marker = (
          <g
            onMouseEnter={() => onHover?.({ repos: [name], createdOn: payload.end })}
            onMouseLeave={() => onHover?.(null)}
          >
            <g className="repo-labels hidden sm:block">
              <line x1={x} y1={cy + 6} x2={poleX} y2={labelTop - 16} stroke="#22d3ee" strokeWidth={1} strokeOpacity={0.3} />
              <RiverSign x={signX} y={labelTop + i * LABEL_LINE_HEIGHT} name={name} />
            </g>
            <circle cx={x} cy={cy} r="10" fill="#22d3ee" opacity="0.08" />
            <circle cx={x} cy={cy} r="6" fill="#22d3ee" opacity="0.15" />
            <circle cx={x} cy={cy} r="3.5" fill="#67e8f9" />
            <circle cx={x} cy={cy} r="1.5" fill="white" opacity="0.8" />
            <circle data-repo-hit cx={x} cy={cy} r="12" fill="transparent" pointerEvents="all" />
          </g>
        );
        return href ? (
          <a
            key={name}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir la web de ${name} en otra pestaña`}
            className="cursor-pointer hover:underline focus:not-focus-visible:outline-none focus-visible:outline-cyan-400"
          >
            {marker}
          </a>
        ) : (
          <g key={name}>{marker}</g>
        );
      })}
    </g>
  );
};

/**
 * Punto pequeño en cada día con commits del repo destacado. Recharts pinta los puntos en una
 * capa aparte de la curva, así que el fundido se aplica aquí también.
 */
export const CommitDayDot = ({ cx, cy, payload, repos, active }: CustomShapeProps & { repos: string[]; active: boolean }) => {
  if (cx == null || cy == null || !payload) return null;
  if (!repos.some((repo) => (payload.dayCommits[repo] ?? 0) > 0)) return null;
  return <circle cx={cx} cy={cy} r="2.5" fill="#67e8f9" className={`${LAYER_FADE} ${active ? 'opacity-100' : 'opacity-0'}`} />;
};

/** Cifra destacada: el valor manda y la etiqueta lo acompaña en tono apagado */
const Stat = ({ testId, value, label }: { testId: string; value: string | number; label: string }) => (
  <div data-testid={testId} className="min-w-0">
    <div className="font-mono text-[18px] leading-none font-medium text-white tabular-nums tracking-tight">{value}</div>
    <div className="mt-1 text-[10px] leading-tight text-white/60">{label}</div>
  </div>
);

/** Minigráfico de barras: neutro y limpio; solo el día actual lleva el acento */
const MiniBars = ({ testId, values, current }: { testId: string; values: number[]; current?: number }) => {
  const max = Math.max(1, ...values);
  return (
    <div data-testid={testId} className="flex h-5 items-end gap-px" aria-hidden="true">
      {values.map((value, i) => (
        <span
          key={i}
          data-bar
          data-value={value}
          data-current={i === current ? '' : undefined}
          className={`min-w-0 flex-1 rounded-[1px] ${
            i === current ? 'bg-cyan-400' : value > 0 ? 'bg-cyan-200/40' : 'bg-transparent'
          }`}
          style={{ height: value > 0 ? `${Math.max(14, (value / max) * 100)}%` : '2px' }}
        />
      ))}
    </div>
  );
};

/** Fila de repo: punto discreto, nombre, marcas y cifra alineada a la derecha */
const RepoRow = ({ name, commits, isPrivate, isNew }: { name: string; commits: number; isPrivate: boolean; isNew: boolean }) => (
  <li className="flex items-center gap-2 min-w-0">
    <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${isNew ? 'bg-cyan-400' : 'bg-white/25'}`} />
    <span className="truncate font-mono text-[11px] text-white/80">{name}</span>
    {isPrivate && <IconLock size={11} className="flex-shrink-0 text-white/30" aria-label="Repositorio privado" />}
    {isNew && <IconSparkles size={11} className="flex-shrink-0 text-cyan-400" aria-label="Repositorio nuevo" />}
    <span className="ml-auto pl-2 font-mono text-[12px] font-medium text-white/90 tabular-nums">{commits}</span>
  </li>
);

/** Rótulo de sección en mono, como el resto de detalles técnicos del hero */
const SectionLabel = ({ children }: { children: string }) => (
  <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/55">{children}</p>
);

/** Ficha del repo destacado: identidad, fechas, cifras del año y su actividad por semanas */
const RepoFocusCard = ({ focus }: { focus: RepoFocus }) => {
  const isPrivate = focus.repos.some((repo) => repo.isPrivate);
  const average = focus.activeDays > 0 ? focus.total / focus.activeDays : 0;

  return (
    <>
      {/* Identidad: nombre del repo y visibilidad */}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-0.5">
          {focus.repos.map((repo) => (
            <div key={repo.name} className="flex items-center gap-1.5 min-w-0">
              {repo.isPrivate ? (
                <IconLock size={13} className="flex-shrink-0 text-white/40" aria-label="Repositorio privado" />
              ) : (
                <IconBrandGithub size={13} className="flex-shrink-0 text-white/40" />
              )}
              <span className="truncate text-[14px] font-semibold tracking-tight text-white">{repo.name}</span>
            </div>
          ))}
        </div>
        <span
          className={`flex-shrink-0 rounded-full border px-2 py-[1px] font-mono text-[9px] uppercase tracking-[0.15em] ${
            isPrivate ? 'border-white/15 text-white/50' : 'border-cyan-400/30 text-cyan-300/80'
          }`}
        >
          {isPrivate ? 'Privado' : 'Público'}
        </span>
      </div>
      <div className="mt-1 flex items-end gap-4 font-mono text-[10px] text-white/60">
        <div>
          <p>Creado el {formatDay(focus.createdOn)}</p>
          {focus.total === 0 && <p>Sin commits en el último año</p>}
        </div>
        <div className="min-w-0 flex-1">
          <MiniBars testId="focus-bars" values={focus.weekly} />
        </div>
      </div>

      {/* Cifras del año */}
      <div className="mt-2 grid grid-cols-3 gap-3">
        <span className="sr-only">Último año</span>
        <Stat testId="focus-total" value={focus.total} label={focus.total === 1 ? 'commit' : 'commits'} />
        <Stat testId="focus-days" value={focus.activeDays} label={focus.activeDays === 1 ? 'día activo' : 'días activos'} />
        <Stat testId="focus-average" value={averageFormatter.format(average)} label="por día activo" />
      </div>
    </>
  );
};

/** Marcador nítido y sobrio sobre el punto activo de la curva */
const CustomActiveDot = ({ cx, cy }: CustomShapeProps) => {
  if (cx == null || cy == null) return null;
  return (
    <g pointerEvents="none">
      <circle cx={cx} cy={cy} r="9" fill="#22d3ee" opacity="0.12" />
      <circle cx={cx} cy={cy} r="4.5" fill="#0a0a0a" stroke="#22d3ee" strokeWidth="2" />
    </g>
  );
};

/** Días que se dibujan en el minigráfico del tooltip */
const DAY_BARS = 30;

/** Contenido del día bajo el cursor: sus cifras, los 30 días que lo rodean y los repos */
const DayCard = ({ point, series }: { point: ScaledHeroPoint; series?: ScaledHeroPoint[] }) => {
  const privacy = new Map(point.repos.map((repo) => [repo.name, repo.isPrivate]));
  const dayRepos = Object.entries(point.dayCommits)
    .map(([name, commits]) => ({ name, commits, isPrivate: privacy.get(name) ?? false }))
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));
  const dayTotal = dayRepos.reduce((sum, repo) => sum + repo.commits, 0);

  // Sin commits ese día, la lista explica la altura de la curva con los repos de los últimos 30 días
  const listedRepos = dayRepos.length > 0 ? dayRepos : point.repos;
  const visibleRepos = listedRepos.slice(0, TOOLTIP_REPO_LIMIT);
  const hiddenRepos = listedRepos.length - visibleRepos.length;

  // Commits diarios de los 30 días que acaban en el punto
  const index = series?.findIndex((other) => other.end === point.end) ?? -1;
  const bars =
    index >= 0
      ? series!
          .slice(Math.max(0, index - DAY_BARS + 1), index + 1)
          .map((other) => Object.values(other.dayCommits).reduce((sum, commits) => sum + commits, 0))
      : [];

  return (
    <div className="grid grid-cols-[42%_1fr] gap-3 sm:gap-5">
      <div className="min-w-0 font-mono tabular-nums">
        <SectionLabel>{formatWeekday(point.end)}</SectionLabel>
        <div className="flex items-end gap-3">
          <p data-testid="day-total" className="flex items-baseline gap-1.5 text-xs text-white/80">
            <span className="text-xl leading-none text-white">{dayTotal}</span>
            {dayTotal === 1 ? 'commit' : 'commits'}<span className="sr-only"> este día</span>
          </p>
          {bars.length > 0 && (
            <div className="min-w-0 flex-1 border-b border-white/10 max-lg:hidden">
              <MiniBars testId="day-bars" values={bars} current={bars.length - 1} />
            </div>
          )}
        </div>
        <p data-testid="range-total" className="mt-1 flex items-center gap-1 text-[11px] text-white/60">
          <span className="text-white/80">{point.commits}</span>
          <span>en <span className="sr-only">los últimos </span>30 días</span>
        </p>
      </div>

      {visibleRepos.length > 0 && (
        <div className="min-w-0" data-testid="repo-list">
          <SectionLabel>{dayRepos.length > 0 ? 'Repos · este día' : 'Últimos 30 días'}</SectionLabel>
          <ul className="space-y-1">
            {visibleRepos.map((repo) => (
              <RepoRow
                key={repo.name}
                name={repo.name}
                commits={repo.commits}
                isPrivate={repo.isPrivate}
                isNew={point.newRepos.includes(repo.name)}
              />
            ))}
          </ul>
          {hiddenRepos > 0 && <p className="mt-1 text-[10px] text-white/30">+{hiddenRepos} repos más</p>}
        </div>
      )}
    </div>
  );
};

/**
 * Conserva el último valor no nulo: cuando `value` pasa a null, `value` sigue siendo el anterior
 * y `active` pasa a false, para poder desvanecerlo en vez de quitarlo de golpe.
 */
export function useLingeringValue<T>(value: T | null): { value: T | null; active: boolean } {
  const [last, setLast] = useState<T | null>(value);
  if (value !== null && value !== last) setLast(value);
  return { value: value ?? last, active: value !== null };
}

/** Exportado solo para los tests del tooltip */
export const CustomTooltip = ({ active, payload, series, focus }: CustomTooltipProps) => {
  const point = payload?.[0]?.payload;
  // Sin foco, el tooltip solo aparece donde la curva tiene altura
  const visible = Boolean(active && point && (focus || point.commits > 0));

  // Se guarda lo último que se mostró para poder desvanecerlo en vez de quitarlo de golpe
  const [shown, setShown] = useState<{ point: ScaledHeroPoint; focus?: RepoFocus | null } | null>(null);
  if (visible && point && (shown?.point !== point || shown?.focus !== focus)) {
    setShown({ point, focus });
  }

  const content = visible && point ? { point, focus } : shown;
  if (!content) return null;

  return (
    <div
      data-testid="tooltip-card"
      data-state={visible ? 'visible' : 'hidden'}
      className="pointer-events-none select-none"
      style={{ position: 'relative', zIndex: 50 }}
    >
      <div
        className={`relative isolate border-b border-white/15 pb-2.5 transition-opacity duration-[180ms] ease-out ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute -inset-x-8 -top-8 bottom-0 -z-10 bg-background/95"
          style={{
            maskImage: 'linear-gradient(to bottom, transparent, black 32px), linear-gradient(to right, transparent, black 32px)',
            maskComposite: 'intersect',
          }}
        />
        {content.focus ? <RepoFocusCard focus={content.focus} /> : <DayCard point={content.point} series={series} />}
      </div>
    </div>
  );
};

export default function ActivityGraph({
  tooltipEnabled = true,
  initialPoints,
}: {
  tooltipEnabled?: boolean
  initialPoints?: HeroPoint[] | CompactHeroPoints | null
}) {
  const [fetchedData, setFetchedData] = useState<ScaledHeroPoint[] | null>(null)
  const [loading, setLoading] = useState(() => initialPoints == null)
  const data = useMemo(
    () => (initialPoints != null ? scaleActivity(expandHeroPoints(initialPoints)) : fetchedData ?? []),
    [initialPoints, fetchedData]
  )
  // undefined: sin medir todavía; null: no se puede medir
  const [chartTop, setChartTop] = useState<number | null | undefined>(undefined);
  const [hover, setHover] = useState<RepoHover | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [frame, setFrame] = useState<RiverFrame | null>(null);
  // Hasta que se sepa que no hay WebGL se cuenta con el río: así la curva no asoma un instante antes que él
  const [hasRiver, setHasRiver] = useState(true);
  // Portal fijo en la esquina inferior derecha, justo encima de "Actividad en tiempo real"
  const [tooltipLayer, setTooltipLayer] = useState<HTMLDivElement | null>(null);
  const hasData = data.length > 0;

  // Techo fijo con un pequeño margen: el pico se queda justo bajo el borde superior del gráfico
  const yMax = useMemo(() => yDomainMax(data.map((point) => point.level)), [data]);

  // Hueco para las orillas: arriba para que el pico no toque los botones y a la derecha para que el
  // arroyo que baja del estanque gire hacia la gráfica con una curva amplia
  const half = frame ? riverHalfWidth(frame.plotWidth) : 0;
  const marginTop = 18 + half;
  const marginRight = frame?.mouth ? Math.max(0, Math.round(frame.plotWidth - frame.mouth.x + half * 2.6)) : 0;

  // Altura con la que se dibujan el río y la gráfica: meandros amplios. Los commits no se tocan
  const levels = useMemo(() => {
    const raw = data.map((point) => point.level);
    if (!frame || raw.length < 2) return raw;
    const stepX = (frame.plotWidth - marginRight) / (raw.length - 1);
    const stepY = (frame.plotHeight - marginTop - PLOT_MARGIN_BOTTOM) / yMax;
    return smoothRiverLevels(raw, half, stepX, stepY);
  }, [data, frame, half, marginTop, marginRight, yMax]);

  // Datos del repo destacado: tramos a encender y ficha del tooltip.
  // chartData siempre lleva la clave `highlight` (null sin foco) para no cambiar la estructura del gráfico
  const chartData = useMemo(
    () => data.map((point, i) => ({ ...point, level: levels[i], highlight: null as number | null })),
    [data, levels]
  );
  // El repo destacado se conserva al quitar el ratón para que el resaltado se desvanezca
  const lingering = useLingeringValue(hover);
  const focusActive = lingering.active;
  const focusView = useMemo(() => {
    const shown = lingering.value;
    if (!shown) return null;
    const activity = repoActivity(data, shown.repos);
    const privacy = new Map(data.flatMap((point) => point.repos.map((repo) => [repo.name, repo.isPrivate] as const)));
    const focus: RepoFocus = {
      repos: shown.repos.map((name) => ({ name, isPrivate: privacy.get(name) })),
      createdOn: shown.createdOn,
      total: activity.total,
      activeDays: activity.activeDays,
      weekly: activity.weekly,
    };
    const chartData = data.map((point, i) => ({
      ...point,
      level: levels[i],
      highlight: activity.highlighted.has(point.end) ? levels[i] : null,
    }));
    return { focus, chartData };
  }, [data, levels, lingering.value]);

  // Evita renders en bucle: solo cambia el estado si cambian los repos destacados
  const handleHover = (next: RepoHover | null) =>
    setHover((current) =>
      current?.createdOn === next?.createdOn && current?.repos.join() === next?.repos.join() ? current : next
    );

  useEffect(() => {
    if (initialPoints != null) return
    let cancelled = false

    async function fetchData() {
      try {
        const response = await fetch('/api/github/activity')
        if (!response.ok) throw new Error(`Activity API responded ${response.status}`)
        const json: { points?: HeroPoint[] } = await response.json()
        if (!cancelled) setFetchedData(scaleActivity(json.points ?? []))
      } catch (error) {
        console.error('Error loading activity graph:', error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchData()
    return () => {
      cancelled = true
    }
  }, [initialPoints])

  // Si no hay actividad que pintar, avisa a SceneLoader para no esperar al tope de 3,8 s
  useEffect(() => {
    if (!loading && data.length === 0) sceneReady('river')
  }, [loading, data.length])

  // Coloca el techo del gráfico justo debajo de los botones y lo recalcula al redimensionar. Se mide con
  // offsetTop, que no ve la animación de entrada del texto: a la primera sale el sitio definitivo
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const hero = wrapper?.parentElement;
    if (!hasData || !wrapper || !hero) return;

    const measure = () => {
      const actions = hero.querySelector<HTMLElement>(HERO_ACTIONS_SELECTOR);
      const box = actions && offsetBox(hero, actions);
      setChartTop(chartTopFor(box && box.top + box.height, wrapper.offsetHeight));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    // Al llegar las fuentes puede crecer el texto y bajar los botones
    const intro = hero.querySelector('[data-journey-intro]');
    if (intro) observer.observe(intro);
    return () => observer.disconnect();
  }, [hasData]);

  // Mide el área de la gráfica y el estanque para trazar el río por el mismo sitio que la curva
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const plot = plotRef.current;
    const hero = wrapper?.parentElement;
    // Con el techo sin medir saldría un río de paso, que habría que volver a trazar enseguida
    if (!hasData || !wrapper || !plot || !hero || chartTop === undefined) return;

    const measure = () => {
      if (wrapper.offsetWidth <= 0 || plot.offsetHeight <= 0) return;
      const pondElement = hero.querySelector<HTMLElement>('[data-hero-pond]');
      const pond = pondElement && pondElement.offsetWidth > 0 ? offsetBox(hero, pondElement) : null;
      const next: RiverFrame = {
        width: wrapper.offsetWidth,
        height: wrapper.offsetHeight,
        plotTop: plot.offsetTop,
        plotWidth: plot.offsetWidth,
        plotHeight: plot.offsetHeight,
        mouth: pond && {
          x: Math.round(pond.left + pond.width * POND_OUTLET.u),
          y: Math.round(pond.top + pond.width * POND_ASPECT * POND_OUTLET.v),
          half: Math.round(pond.width * POND_OUTLET.half),
        },
      };
      setFrame((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [hasData, chartTop]);

  const river = useMemo(() => {
    if (!frame || data.length < 2) return null;
    const usableWidth = frame.plotWidth - marginRight;
    const usableHeight = frame.plotHeight - marginTop - PLOT_MARGIN_BOTTOM;
    const curve = levels.map((level, i) => ({
      x: (i / (data.length - 1)) * usableWidth,
      y: frame.plotTop + marginTop + (1 - level / yMax) * usableHeight,
    }));
    // Claros en la orilla donde van el rótulo NOW y los nombres de proyecto
    const head = curve[curve.length - 1];
    const labelOffsets = data.map((point, i) => {
      if (!point.newRepos.length) return LABEL_OFFSET;
      const drop = labelDrop(curve, i, half, Math.max(...point.newRepos.map(signWidth))) + LABEL_SHORE_GAP;
      // Ningún tablón se sale del gráfico (se recortaría): abajo del todo pisa un poco la orilla
      const stacked = (point.newRepos.length - 1) * LABEL_LINE_HEIGHT;
      const room = frame.plotTop + frame.plotHeight - curve[i].y - (i % 2) * LABEL_STAGGER - stacked - 18;
      return Math.min(drop, Math.max(LABEL_OFFSET, room));
    });
    // Los proyectos de días vecinos comparten orilla: cada tablón (o pila del mismo día) busca hueco
    const signed = data.flatMap((point, i) => (point.newRepos.length ? [i] : []));
    const spread = spreadSigns(
      signed.map((i) => {
        const names = data[i].newRepos;
        return {
          x: curve[i].x,
          top: curve[i].y + labelOffsets[i] + (i % 2) * LABEL_STAGGER - 8,
          width: Math.max(...names.map(signWidth)) + (names.length - 1) * 24,
          height: SIGN_HEIGHT + (names.length - 1) * LABEL_LINE_HEIGHT,
        };
      }),
      frame.width - 4
    );
    const labelShifts = data.map(() => 0);
    signed.forEach((i, k) => {
      labelShifts[i] = Math.round(spread[k] - curve[i].x);
    });
    const clearings = [
      { x: head.x - half - 20, y: head.y - half - 20, radius: 52 },
      ...data.flatMap((point, i) =>
        point.newRepos.length
          ? [{ x: curve[i].x + labelShifts[i], y: curve[i].y + labelOffsets[i] + 6 + (i % 2) * LABEL_STAGGER, radius: Math.max(46, Math.max(...point.newRepos.map(signWidth)) / 2 + 8) }]
          : []
      ),
    ];
    const path = buildRiverPath(curve, half, frame.mouth);
    // La orilla es más frondosa donde hubo más commits (al cuadrado, para que se note la diferencia),
    // con un mínimo para que nunca quede pelada. A la derecha de hoy es el arroyo del estanque: nada.
    const top = Math.max(1e-6, ...levels);
    const lushAt = (x: number) => {
      if (x > usableWidth + 1) return 0;
      const level = levels[Math.round(Math.max(0, x / usableWidth) * (data.length - 1))] ?? 0;
      return 0.25 + 0.75 * (level / top) ** 2;
    };
    return { path, clearings, labelOffsets, labelShifts, lushAt };
  }, [data, levels, frame, half, marginTop, marginRight, yMax]);

  const plotGeometry = useMemo(() => {
    const plotWidth = frame?.plotWidth ?? 1200;
    const plotHeight = frame?.plotHeight ?? 320;
    const usableWidth = Math.max(1, plotWidth - marginRight);
    const usableHeight = Math.max(1, plotHeight - marginTop - PLOT_MARGIN_BOTTOM);
    const baseY = marginTop + usableHeight;
    const points: SvgPoint[] = levels.map((level, i) => ({
      x: data.length > 1 ? (i / (data.length - 1)) * usableWidth : 0,
      y: marginTop + (1 - level / yMax) * usableHeight,
    }));
    const linePath = monotoneXPath(points);
    const areaPath = areaPathFrom(points, baseY);
    return { plotWidth, plotHeight, usableWidth, baseY, points, linePath, areaPath };
  }, [frame, marginRight, marginTop, levels, data.length, yMax]);

  const highlightSegments = useMemo(() => {
    if (!focusView) return [] as { line: string; area: string }[];
    const segments: SvgPoint[][] = [];
    let current: SvgPoint[] = [];
    focusView.chartData.forEach((point, i) => {
      if (point.highlight != null) {
        current.push(plotGeometry.points[i]);
      } else if (current.length) {
        segments.push(current);
        current = [];
      }
    });
    if (current.length) segments.push(current);
    return segments
      .filter((seg) => seg.length >= 2)
      .map((seg) => ({ line: monotoneXPath(seg), area: areaPathFrom(seg, plotGeometry.baseY) }));
  }, [focusView, plotGeometry]);

  const handlePlotMove = (event: MouseEvent<SVGSVGElement>) => {
    if (!tooltipEnabled || data.length < 2) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const relX = event.clientX - rect.left;
    if (relX < -8 || relX > plotGeometry.usableWidth + 12) {
      setActiveIndex(null);
      return;
    }
    const ratio = Math.max(0, Math.min(1, relX / plotGeometry.usableWidth));
    const idx = Math.round(ratio * (data.length - 1));
    setActiveIndex((current) => (current === idx ? current : idx));
  };

  if (loading || data.length === 0) return null;

  const activePoint = activeIndex !== null ? chartData[activeIndex] : null;
  const activeCoord = activeIndex !== null ? plotGeometry.points[activeIndex] : null;
  const lastCoord = plotGeometry.points[plotGeometry.points.length - 1];
  const focusRepos = focusView?.focus.repos.map((repo) => repo.name) ?? [];
  const tooltipPayload = activePoint ? [{ payload: activePoint }] : focusView ? [{ payload: chartData[0] }] : [];

  return (
    <>
    <div
      ref={wrapperRef}
      className="hero-fade-in absolute inset-0 w-full h-full pointer-events-none z-0 select-none"
    >
      {river && frame && (
        <HeroRiver
          path={river.path}
          clearings={river.clearings}
          lushAt={river.lushAt}
          width={frame.width}
          height={frame.height}
          dimmed={focusActive}
          onReady={setHasRiver}
        />
      )}

      {/* El chart empieza bajo los botones del hero, así el pico nunca invade el texto */}
      <div
        ref={plotRef}
        className="absolute left-0 right-0 bottom-36 sm:bottom-24 pointer-events-auto [&_g:focus:not(:focus-visible)]:outline-none"
        style={{ top: chartTop ?? '10%', overflow: 'visible' }}
        onMouseLeave={
          tooltipEnabled
            ? () => {
                setHover(null);
                setActiveIndex(null);
              }
            : undefined
        }
      >
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          viewBox={`0 0 ${plotGeometry.plotWidth} ${plotGeometry.plotHeight}`}
          overflow="visible"
          onMouseMove={tooltipEnabled ? handlePlotMove : undefined}
          className="block h-full w-full overflow-visible"
        >
          {frame && (
          <>
          {/* Área transparente de captura para que mousemove responda en todo el gráfico también en WebKit */}
          <rect x={0} y={0} width={plotGeometry.plotWidth} height={plotGeometry.plotHeight} fill="transparent" />
          <defs>
            <linearGradient id="colorActivity" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.14} />
              <stop offset="60%" stopColor="#22d3ee" stopOpacity={0.06} />
              <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
            </linearGradient>
            {/* Relleno apagado para el resto de la curva mientras hay un repo destacado */}
            <linearGradient id="colorMuted" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#71717a" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#71717a" stopOpacity={0} />
            </linearGradient>
          </defs>

          {/* Curva apagada (gris), visible solo sin río WebGL */}
          {!hasRiver && (
            <g>
              <path d={plotGeometry.areaPath} fill="url(#colorMuted)" />
              <path d={plotGeometry.linePath} fill="none" stroke="#52525b" strokeWidth={1.2} strokeOpacity={0.7} />
            </g>
          )}

          {/* Curva normal en cian (fallback sin WebGL); se desvanece mientras hay un repo destacado */}
          {!hasRiver && (
            <g className={`${LAYER_FADE} ${focusActive ? 'opacity-0' : 'opacity-100'}`}>
              <path d={plotGeometry.areaPath} fill="url(#colorActivity)" />
              <path d={plotGeometry.linePath} fill="none" stroke="#22d3ee" strokeWidth={1.2} strokeOpacity={0.7} />
            </g>
          )}

          {/* Tramos encendidos: los días con commits del repo destacado (y sus vecinos) */}
          <g className={`${LAYER_FADE} ${focusActive ? 'opacity-100' : 'opacity-0'}`}>
            {highlightSegments.map((seg, idx) => (
              <g key={idx}>
                {!hasRiver && <path d={seg.area} fill="url(#colorActivity)" />}
                <path d={seg.line} fill="none" stroke="#22d3ee" strokeWidth={1.8} />
              </g>
            ))}
            {focusRepos.length > 0 &&
              chartData.map((point, i) => {
                const coord = plotGeometry.points[i];
                if (!coord) return null;
                return (
                  <CommitDayDot
                    key={point.end}
                    cx={coord.x}
                    cy={coord.y}
                    payload={point}
                    repos={focusRepos}
                    active={focusActive}
                  />
                );
              })}
          </g>

          {/* Marcador NOW en el último punto */}
          {lastCoord && (
            <g transform={`translate(${-(hasRiver ? half : 0)} ${-(hasRiver ? half : 0)})`}>
              <text
                x={lastCoord.x - 4}
                y={lastCoord.y - 18}
                textAnchor="end"
                fontSize="10"
                fontFamily="monospace"
                fontWeight="bold"
                fill="#a5f3fc"
                stroke="#0a0a0a"
                strokeWidth={3}
                paintOrder="stroke"
                letterSpacing="0.2em"
              >
                NOW
              </text>
              <line x1={lastCoord.x + 2} y1={lastCoord.y - 14} x2={lastCoord.x - 1} y2={lastCoord.y - 1} stroke="#22d3ee" strokeWidth={1} strokeOpacity={0.5} />
              <polygon
                points={`${lastCoord.x - 1},${lastCoord.y - 1} ${lastCoord.x + 2},${lastCoord.y - 6} ${lastCoord.x + 5},${lastCoord.y - 4}`}
                fill="#22d3ee"
                opacity={0.5}
              />
            </g>
          )}

          {/* Punto activo al pasar el ratón por la curva */}
          {tooltipEnabled && !focusActive && activeCoord && activePoint && activePoint.commits > 0 && (
            <CustomActiveDot cx={activeCoord.x} cy={activeCoord.y} />
          )}

          {/* Puntos y tablones de cada repositorio creado */}
          {chartData.map((point, i) => {
            if (!point.newRepos.length) return null;
            const coord = plotGeometry.points[i];
            if (!coord) return null;
            return (
              <RepoMarker
                key={point.end}
                cx={coord.x}
                cy={coord.y}
                index={i}
                payload={point}
                onHover={tooltipEnabled ? handleHover : undefined}
                labelOffsets={hasRiver ? river?.labelOffsets : undefined}
                labelShifts={hasRiver ? river?.labelShifts : undefined}
              />
            );
          })}
          </>
          )}
        </svg>
      </div>

    </div>

    {tooltipEnabled &&
      tooltipLayer &&
      createPortal(
        <CustomTooltip
          active={activeIndex !== null || focusActive}
          payload={tooltipPayload}
          series={data}
          focus={focusActive ? focusView?.focus : null}
        />,
        tooltipLayer
      )}

    {/* El detalle comparte los dos márgenes del rótulo, incluso al cambiar de fuente. */}
    <div className="pointer-events-none absolute bottom-14 right-6 z-20 flex w-[calc(100%-3rem)] items-center justify-end gap-2 sm:bottom-4 sm:w-80 lg:w-auto">
      <div ref={setTooltipLayer} className="absolute inset-x-0 bottom-full mb-2.5" />
      {/* Punto "en directo": halo que late alrededor de un punto fijo */}
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-60 animate-ping" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
      </span>
      <span className="text-[10px] font-mono uppercase tracking-[0.2em]">
        <span className="text-cyan-300/90">Actividad en tiempo real</span>
        <span className="hidden text-white/45 lg:inline"> · commits del último año</span>
      </span>
    </div>
    </>
  );
}
