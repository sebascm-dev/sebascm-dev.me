'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import type { projects } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'

type Project = Pick<InferSelectModel<typeof projects>, 'id' | 'slug' | 'title' | 'coverUrl'>

const CARD_LAYOUT = [
  { top: '0rem', left: '1.25rem', rotate: -6, pushX: -20, pushY: -12 },
  { top: '4.5rem', left: '0rem', rotate: 4, pushX: 22, pushY: 8 },
  { top: '9rem', left: '1.75rem', rotate: -3, pushX: -16, pushY: 18 },
]

export default function HeroProjectStack({ projects }: { projects: Project[] }) {
  const [hovered, setHovered] = useState<number | null>(null)

  const cards = projects.slice(0, 3)
  if (cards.length === 0) return null

  return (
    <div className="relative w-72 h-72">
      {cards.map((project, i) => {
        const layout = CARD_LAYOUT[i]
        const isHovered = hovered === i
        const isPushed = hovered !== null && !isHovered
        const x = isPushed ? layout.pushX : 0
        const y = isHovered ? -14 : isPushed ? layout.pushY : 0
        const rotate = isHovered ? 0 : layout.rotate
        const scale = isHovered ? 1.08 : isPushed ? 0.96 : 1

        return (
          <div
            key={project.id}
            className="absolute w-64 aspect-video transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none will-change-transform"
            style={{
              top: layout.top,
              left: layout.left,
              zIndex: isHovered ? 50 : 30 - i * 10,
              transform: `translate3d(${x}px, ${y}px, 0) rotate(${rotate}deg) scale(${scale})`,
            }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <Link
              href={`/proyectos/${project.slug}`}
              prefetch
              className="relative group block w-full h-full rounded-xl border border-white/15 bg-white/[0.06] backdrop-blur-2xl overflow-hidden shadow-2xl shadow-black/40"
            >
              <div className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent z-10" />
              <div className="absolute inset-0">
                {project.coverUrl ? (
                  <Image
                    src={project.coverUrl}
                    alt={`Portada de ${project.title}`}
                    fill
                    priority
                    sizes="256px"
                    className="object-cover opacity-60 group-hover:opacity-80 transition-opacity"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#0a0a0a]">
                    <svg
                      aria-hidden="true"
                      width={22}
                      height={22}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-white/10"
                    >
                      <path d="M11 19h-6a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v4" />
                      <path d="M20 21l2 -2l-2 -2" />
                      <path d="M17 17l-2 2l2 2" />
                    </svg>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
              </div>
              <div className="absolute inset-x-0 bottom-0 p-3">
                <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--accent)] mb-1">
                  {i === 0 ? 'Último proyecto' : 'Proyecto'}
                </p>
                <p className="text-sm font-semibold text-white leading-tight truncate">
                  {project.title}
                </p>
              </div>
            </Link>
          </div>
        )
      })}
    </div>
  )
}
