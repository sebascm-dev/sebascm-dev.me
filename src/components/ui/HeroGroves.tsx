'use client'

// Los últimos proyectos, en la ribera del escritorio: una losa de piedra al sol, una manta de merienda y una
// balsa. Cuál le toca a cada uno lo dice grove-theme.ts, y su sitio lo busca grove-layout.ts.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import PlotLink from '@/components/plot/PlotLink'
import type { JourneyStop } from '@/lib/journey-stops'
import { paintGrove } from './grove'
import { MAX_GROVES, placeGroves, type GroveOrder, type GrovePlacement } from './grove-layout'
import { publishGroves } from './grove-store'
import { groveKinds, type GroveTheme } from './grove-theme'
import { Ground, Rim } from './ProjectGroves'
import { riverStage, riverVersion, subscribeRiver } from './river-store'
import RiverSign, { SIGN_HEIGHT, signWidth } from './RiverSign'
import { offsetBox } from './scene-measure'
import { useWideScene } from './use-wide-scene'
import { plantTrees, type Tree } from './woods'

/** Si en este tiempo no hay río (sin datos o sin WebGL), las pozas se colocan sin él */
const RIVER_TIMEOUT_MS = 5000
const POND_ASPECT = 0.8

/** Lo que ocupan de verdad las letras de cada bloque, no su caja, que llega hasta el final de la columna */
function textBoxes(hero: HTMLElement) {
  const origin = hero.getBoundingClientRect()
  return [...hero.querySelectorAll<HTMLElement>('[data-journey-intro] > *')].flatMap((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const box = range.getBoundingClientRect()
    return box.width > 0 && box.height > 0
      ? [{ left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height }]
      : []
  })
}

/** Los sitios y los árboles que se plantan a su alrededor */
interface Grounds {
  places: GrovePlacement[]
  trees: Tree[]
}
const EMPTY: Grounds = { places: [], trees: [] }

function findPlaces(hero: HTMLElement, orders: GroveOrder[]): Grounds {
  const pond = hero.querySelector<HTMLElement>('[data-hero-pond]')
  if (!pond || !pond.offsetWidth) return EMPTY
  const river = riverStage()
  const space = {
    width: hero.offsetWidth,
    height: hero.offsetHeight,
    texts: textBoxes(hero),
    pond: { ...offsetBox(hero, pond), height: pond.offsetWidth * POND_ASPECT },
    path: river?.path ?? null,
    labels: river?.clearings ?? [],
  }
  const places = placeGroves(orders, space)
  return { places, trees: plantTrees(space, places) }
}

/** Sitio de cada poza; se busca de nuevo cuando cambian el río, la ventana o el texto */
function usePlaces(orders: GroveOrder[], hasRiver: boolean): Grounds {
  const wide = useWideScene()
  const river = useSyncExternalStore(subscribeRiver, riverVersion, () => 0)
  const [riverless, setRiverless] = useState(!hasRiver)
  const [grounds, setGrounds] = useState(EMPTY)

  useEffect(() => {
    if (river || riverless) return
    const timer = window.setTimeout(() => setRiverless(true), RIVER_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [river, riverless])

  const ready = wide && (river > 0 || riverless)
  useEffect(() => {
    const hero = document.getElementById('hero')
    const intro = hero?.querySelector('[data-journey-intro]')
    if (!ready || !hero || !intro) return
    const sync = () => {
      const next = findPlaces(hero, orders)
      setGrounds((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
    }
    const observer = new ResizeObserver(sync)
    observer.observe(hero)
    observer.observe(intro)
    return () => observer.disconnect()
  }, [ready, river, orders])

  return ready ? grounds : EMPTY
}

/** De qué está hecho lo que lleva la captura */
const SURFACES: Record<GroveTheme, string> = { slab: 'hero-grove-stone', blanket: 'hero-grove-cloth', raft: '' }

function Place({ project, place, painted }: {
  project: JourneyStop
  place: GrovePlacement | undefined
  painted: ReturnType<typeof paintGrove> | undefined
}) {
  const { pool, text, kind, bay } = place ?? {}
  const isSunk = kind?.theme === 'raft' && !bay
  return (
    <li
      className={`absolute ${place ? 'hero-fade-in' : 'invisible'}`}
      style={pool && { left: pool.left, top: pool.top, width: pool.width }}
    >
      <PlotLink
        href={project.href}
        aria-label={project.title}
        data-grove-theme={kind?.theme}
        className="hero-grove pointer-events-auto block rounded-3xl text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-[var(--accent)]"
      >
        <span className={`relative block ${kind?.theme === 'raft' && bay ? 'hero-grove-afloat' : ''}`} style={{ height: pool?.height ?? 110 }}>
          {project.image && (
            <span data-testid="hero-grove-image" className={`absolute inset-0 overflow-hidden ${isSunk ? 'hero-grove-sunk' : SURFACES[kind?.theme ?? 'raft']}`}>
              <Image src={project.image} alt="" fill sizes="220px" className="hero-grove-web object-contain bg-[#111918]" />
            </span>
          )}
          {painted?.rim && pool && <Rim rim={painted.rim} plants={painted.plants} pool={pool} testId="hero-grove-rim" />}
        </span>
        {text && pool && (
          // El mismo tablón que llevan los sitios del río
          <svg
            aria-hidden="true"
            className="absolute overflow-visible"
            width={text.width}
            height={SIGN_HEIGHT}
            style={{ left: text.left - pool.left, top: text.top - pool.top }}
          >
            <RiverSign x={text.width / 2} y={16} name={project.title} />
          </svg>
        )}
        {/* Aún en obras: va a su ritmo, junto al tablón */}
        {project.building && text && pool && (
          <span aria-hidden="true" className="journey-turtle absolute" style={{ left: text.left - pool.left + text.width + 2, top: text.top - pool.top - 10 }} />
        )}
      </PlotLink>
    </li>
  )
}

export default function HeroGroves({ projects, hasRiver }: { projects: JourneyStop[]; hasRiver: boolean }) {
  // Los tres últimos: llegan del más nuevo al más antiguo
  const shown = useMemo(() => projects.slice(0, MAX_GROVES), [projects])
  const orders = useMemo(() => groveKinds(shown).map((kind, i) => ({ ...kind, sign: signWidth(shown[i].title) })), [shown])
  const { places, trees } = usePlaces(orders, hasRiver)
  const painted = useMemo(() => places.map((place, i) => paintGrove(place, null, i * 7 + 1)), [places])

  // La tortuga y los patos les hacen sitio, y la escena planta los árboles
  useEffect(() => {
    publishGroves(places, trees)
    return () => publishGroves([])
  }, [places, trees])

  return (
    <>
      <div aria-hidden="true" className="hero-fade-in pointer-events-none absolute inset-0 z-0 hidden overflow-hidden xl:block">
        {painted.map(({ ground }, i) => (
          <Ground key={i} ground={ground} testId="hero-grove" />
        ))}
        {painted.map(({ floor }, i) => floor && <Ground key={i} ground={floor} testId="hero-grove" planted={false} />)}
      </div>
      {/* Por encima del río y sus rótulos, y por debajo de los animales */}
      <ul aria-label="Proyectos" className="pointer-events-none absolute inset-0 z-[12] hidden xl:block">
        {shown.map((project, i) => (
          <Place key={project.key} project={project} place={places[i]} painted={painted[i]} />
        ))}
      </ul>
    </>
  )
}
