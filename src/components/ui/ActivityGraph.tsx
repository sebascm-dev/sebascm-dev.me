'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceDot
} from 'recharts';
import { IconBrandGithub, IconLock, IconSparkles } from '@tabler/icons-react';
import { repoActivity, scaleActivity, yDomainMax, type HeroPoint, type ScaledHeroPoint } from '@/lib/github/hero';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import RiverBoats from './RiverBoats';
import RiverSign, { SIGN_HEIGHT, signWidth, spreadSigns } from './RiverSign';
import HeroRiver from './HeroRiver';
import { buildRiverPath, labelDrop, riverHalfWidth, smoothRiverLevels } from './river-geometry';
import { arrivalOpacity } from './river-reveal';
import { POND_OUTLET } from './pond-shader';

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
  /** Distancia del río a la que está cada día: el punto aparece cuando le llega el agua */
  arrivals?: number[];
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

/** Estilo que mantiene oculto lo que está sobre el cauce hasta que lo alcanza el agua */
const arrivalStyle = (arrivals: number[] | undefined, index: number) =>
  arrivals?.[index] == null ? undefined : { opacity: arrivalOpacity(arrivals[index]) };

/**
 * Punto brillante con el nombre de cada repo, en el día exacto en que se creó (público o privado).
 * Las etiquetas van siempre debajo del punto, dentro del área rellena: el texto del hero
 * queda por encima de la curva y así nunca se pisan. Los días alternos se escalonan.
 */
export const RepoMarker = ({ cx, cy, index = 0, payload, onHover, arrivals, labelOffsets, labelShifts }: RepoMarkerProps) => {
  if (cx == null || cy == null || !payload?.newRepos.length) return null;

  const names = payload.newRepos;
  const labelTop = cy + (labelOffsets?.[index] ?? LABEL_OFFSET) + (index % 2) * LABEL_STAGGER + 8;

  return (
    <g className="repo-markers" style={arrivalStyle(arrivals, index)}>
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
export const CommitDayDot = ({ cx, cy, index = 0, payload, repos, active, arrivals }: CustomShapeProps & { repos: string[]; active: boolean; arrivals?: number[] }) => {
  if (cx == null || cy == null || !payload) return null;
  if (!repos.some((repo) => (payload.dayCommits[repo] ?? 0) > 0)) return null;
  return (
    <g style={arrivalStyle(arrivals, index)}>
      <circle cx={cx} cy={cy} r="2.5" fill="#67e8f9" className={`${LAYER_FADE} ${active ? 'opacity-100' : 'opacity-0'}`} />
    </g>
  );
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
const CustomActiveDot = ({ cx, cy, index = 0, arrivals }: CustomShapeProps & { arrivals?: number[] }) => {
  if (cx == null || cy == null) return null;
  return (
    <g pointerEvents="none" style={arrivalStyle(arrivals, index)}>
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
  initialPoints?: HeroPoint[] | null
}) {
  const reducedMotion = useReducedMotion()
  // Los barquitos esperan a que el agua haya recorrido todo el cauce
  const [riverDone, setRiverDone] = useState(false)
  const [fetchedData, setFetchedData] = useState<ScaledHeroPoint[] | null>(null)
  const [loading, setLoading] = useState(() => initialPoints == null)
  const data = useMemo(
    () => (initialPoints != null ? scaleActivity(initialPoints) : fetchedData ?? []),
    [initialPoints, fetchedData]
  )
  const [chartTop, setChartTop] = useState<number | null>(null);
  const [hover, setHover] = useState<RepoHover | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<RiverFrame | null>(null);
  const [riverReady, setRiverReady] = useState(false);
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

  // Coloca el techo del gráfico justo debajo de los botones y lo recalcula al redimensionar
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!hasData || !wrapper) return;

    const measure = () => {
      const actions = wrapper.parentElement?.querySelector(HERO_ACTIONS_SELECTOR);
      const box = wrapper.getBoundingClientRect();
      const actionsBottom = actions ? actions.getBoundingClientRect().bottom - box.top : null;
      setChartTop(chartTopFor(actionsBottom, box.height));
    };

    measure();
    // El texto del hero entra con una animación que lo desplaza unos px: se vuelve a medir al acabar
    const timer = setTimeout(measure, 500);
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [hasData]);

  // Mide el área de la gráfica y el estanque para trazar el río por el mismo sitio que la curva
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const plot = plotRef.current;
    if (!hasData || !wrapper || !plot) return;

    const measure = () => {
      const box = wrapper.getBoundingClientRect();
      const plotBox = plot.getBoundingClientRect();
      if (box.width <= 0 || plotBox.height <= 0) return;
      const pond = wrapper.parentElement?.querySelector('[data-hero-pond]')?.getBoundingClientRect();
      const visiblePond = pond && pond.width > 0 ? pond : null;
      const next: RiverFrame = {
        width: Math.round(box.width),
        height: Math.round(box.height),
        plotTop: Math.round(plotBox.top - box.top),
        plotWidth: Math.round(plotBox.width),
        plotHeight: Math.round(plotBox.height),
        mouth: visiblePond
          ? {
              x: Math.round(visiblePond.left - box.left + visiblePond.width * POND_OUTLET.u),
              y: Math.round(visiblePond.top - box.top + visiblePond.width * POND_ASPECT * POND_OUTLET.v),
              half: Math.round(visiblePond.width * POND_OUTLET.half),
            }
          : null,
      };
      setFrame((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };

    measure();
    // Los textos y el estanque entran con animación: se repite cuando ya están quietos
    const timers = [setTimeout(measure, 500), setTimeout(measure, 1600)];
    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    observer.observe(plot);
    return () => {
      timers.forEach(clearTimeout);
      observer.disconnect();
    };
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
    // El cauce va de hoy hacia atrás: el último vértice es el día más antiguo
    const arrivals = data.map((_, i) => path.lengths[path.lengths.length - 1 - i]);
    // La orilla es más frondosa donde hubo más commits (al cuadrado, para que se note la diferencia),
    // con un mínimo para que nunca quede pelada. A la derecha de hoy es el arroyo del estanque: nada.
    const top = Math.max(1e-6, ...levels);
    const lushAt = (x: number) => {
      if (x > usableWidth + 1) return 0;
      const level = levels[Math.round(Math.max(0, x / usableWidth) * (data.length - 1))] ?? 0;
      return 0.25 + 0.75 * (level / top) ** 2;
    };
    return { path, clearings, arrivals, labelOffsets, labelShifts, lushAt };
  }, [data, levels, frame, half, marginTop, marginRight, yMax]);

  // El avance del agua se publica como variable CSS: los rótulos aparecen sin volver a renderizar
  const publishFront = useCallback((front: number) => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    if (front === Infinity) {
      wrapper.style.removeProperty('--river-front');
      setRiverDone(true);
    } else wrapper.style.setProperty('--river-front', front.toFixed(0));
  }, []);

  if (loading || data.length === 0) return null;

  const arrivals = riverReady ? river?.arrivals : undefined;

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
          onReady={setRiverReady}
          onFront={publishFront}
        />
      )}

      {/* El chart empieza bajo los botones del hero, así el pico nunca invade el texto */}
      <div
        ref={plotRef}
        className="absolute left-0 right-0 bottom-36 sm:bottom-24 pointer-events-auto [&_g:focus:not(:focus-visible)]:outline-none"
        style={{ top: chartTop ?? '10%', overflow: 'visible' }}
        onMouseLeave={tooltipEnabled ? () => setHover(null) : undefined}
      >
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 1200, height: 320 }}>
          <AreaChart data={focusView?.chartData ?? chartData} margin={{ top: marginTop, right: marginRight, left: 0, bottom: PLOT_MARGIN_BOTTOM }} accessibilityLayer={false}>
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

            <XAxis hide />
            <YAxis hide domain={[0, yMax]} />

            {/* Desmontado por completo cuando está desactivado: ni Recharts hace su propio tracking interno */}
            {tooltipEnabled && (
              <Tooltip
                content={<CustomTooltip series={data} focus={focusActive ? focusView?.focus : null} />}
                cursor={false}
                // Portal anclado justo encima del rótulo "Actividad en tiempo real"
                portal={tooltipLayer}
                wrapperStyle={{
                  zIndex: 200,
                  position: 'static',
                  // Recharts lo oculta de golpe; la visibilidad la controla el fundido del propio tooltip
                  visibility: 'visible',
                }}
              />
            )}

            <ReferenceDot
              x={data.length - 1}
              y={levels[levels.length - 1]}
              r={0}
              shape={(props: CustomShapeProps) => {
                const { cx, cy } = props;
                if (cx == null || cy == null) return <g />; // Recharts espera un elemento SVG
                // Con río, el rótulo se aparta hasta la orilla para no quedar dentro del agua
                const shore = riverReady ? half : 0;
                return (
                  <g transform={`translate(${-shore} ${-shore})`} style={arrivalStyle(arrivals, data.length - 1)}>
                    {/* Label NOW — a la izquierda arriba del punto */}
                    <text
                      x={cx - 4}
                      y={cy - 18}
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
                    {/* Línea diagonal desde el label al punto */}
                    <line x1={cx + 2} y1={cy - 14} x2={cx - 1} y2={cy - 1} stroke="#22d3ee" strokeWidth={1} strokeOpacity={0.5} />
                    {/* Punta de flecha */}
                    <polygon
                      points={`${cx - 1},${cy - 1} ${cx + 2},${cy - 6} ${cx + 5},${cy - 4}`}
                      fill="#22d3ee"
                      opacity={0.5}
                    />
                  </g>
                );
              }}
            />

            {/* Curva apagada (gris), siempre debajo: queda a la vista cuando se destaca un repo */}
            <Area
              type="monotoneX"
              dataKey="level"
              baseValue={0}
              stroke="#52525b"
              strokeWidth={1.2}
              strokeOpacity={riverReady ? 0 : 0.7}
              fillOpacity={1}
              fill={riverReady ? 'transparent' : 'url(#colorMuted)'}
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />

            {/* Curva normal en cian. monotoneX: suave y sin pasarse de los datos (sin valles bajo cero).
                Se desvanece mientras hay un repo destacado */}
            <Area
              type="monotoneX"
              dataKey="level"
              baseValue={0}
              stroke="#22d3ee"
              strokeWidth={1.2}
              strokeOpacity={riverReady ? 0 : 0.7}
              fillOpacity={1}
              fill={riverReady ? 'transparent' : 'url(#colorActivity)'}
              className={`${LAYER_FADE} ${focusActive ? 'opacity-0' : 'opacity-100'}`}
              dot={false}
              activeDot={focusActive ? false : <CustomActiveDot arrivals={arrivals} />}
              isAnimationActive={false}
            />

            {/* Tramos encendidos: los días con commits del repo destacado (y sus vecinos).
                Siempre montado (vacío sin foco): añadir la capa al vuelo rehace los puntos de
                repos y el navegador lo interpreta como que el cursor ha salido */}
            <Area
              type="monotoneX"
              dataKey="highlight"
              baseValue={0}
              connectNulls={false}
              stroke="#22d3ee"
              strokeWidth={1.8}
              fillOpacity={1}
              fill={riverReady ? 'transparent' : 'url(#colorActivity)'}
              className={`${LAYER_FADE} ${focusActive ? 'opacity-100' : 'opacity-0'}`}
              dot={<CommitDayDot repos={focusView?.focus.repos.map((repo) => repo.name) ?? []} active={focusActive} arrivals={arrivals} />}
              activeDot={false}
              isAnimationActive={false}
            />

            {/* Capa invisible solo para los puntos de repos, siempre por encima de las curvas */}
            <Area
              type="monotoneX"
              dataKey="level"
              stroke="none"
              fill="none"
              dot={
                <RepoMarker
                  onHover={tooltipEnabled ? handleHover : undefined}
                  labelOffsets={riverReady ? river?.labelOffsets : undefined}
                  labelShifts={riverReady ? river?.labelShifts : undefined}
                  arrivals={arrivals}
                />
              }
              activeDot={false}
              isAnimationActive={false}
            />

          </AreaChart>
        </ResponsiveContainer>
      </div>

      {river && riverReady && (riverDone || reducedMotion) && (
        <RiverBoats path={river.path} />
      )}

      {/* Cortina de reveal izquierda→derecha: solo sin río, que se descubre él mismo desde el estanque */}
      {!riverReady && (
        <div
          className="hero-curtain absolute left-0 right-0 bottom-[5%] pointer-events-none z-20 will-change-transform"
          style={{ top: chartTop ?? '10%', background: '#0a0a0a', transformOrigin: 'right' }}
        />
      )}

    </div>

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
