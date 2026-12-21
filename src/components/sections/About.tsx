'use client'

import { motion } from 'framer-motion'
import Image from 'next/image'
import { IconSchool, IconRocket, IconMapPin, IconFileDownload } from '@tabler/icons-react'
import { about } from '@/data/about'
import type { profile as profileTable } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'

type Profile = InferSelectModel<typeof profileTable>

interface AboutProps {
  profile?: Profile | null
}

export default function About({ profile }: AboutProps) {
  const fullName =
    [profile?.firstName, profile?.lastName1, profile?.lastName2].filter(Boolean).join(' ') || about.name
  const bio = profile?.bio || about.bio
  const degree = profile?.degree || 'Ing. Informática · UHU'
  const location =
    profile?.location && profile?.province
      ? `${profile.location}, ${profile.province}`
      : profile?.location ?? profile?.province ?? 'Huelva, España'
  const photoSrc = profile?.avatarUrl || about.photo
  const available = profile?.available ?? true

  const highlights = [
    {
      icon: IconSchool,
      label: 'Formación',
      value: degree,
      detail: '3.er curso · base sólida',
    },
    {
      icon: IconRocket,
      label: 'Enfoque',
      value: 'Producto real',
      detail: 'De la idea a producción',
    },
    {
      icon: IconMapPin,
      label: 'Base',
      value: location,
      detail: 'Remoto y presencial',
    },
  ]

  return (
    <section id="sobre-mi" className="relative z-10 border-t border-[var(--border)] bg-[var(--background)] py-28">
      {/* Glow ambiental muy sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-cyan-500/[0.04] blur-3xl"
      />

      <div className="relative mx-auto max-w-5xl px-6">
        <div className="mb-14 flex items-center gap-4">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-[var(--accent)]">
            01 · Sobre mí
          </p>
          <div className="h-px flex-1 bg-gradient-to-r from-[var(--accent)]/30 via-white/[0.06] to-transparent" />
        </div>

        <motion.div
          className="grid items-start gap-12 lg:grid-cols-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          {/* Narrativa + tarjetas de pilares */}
          <div className="lg:col-span-7">
            <h2 className="mb-6 text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl">
              Ingeniería, visión de producto y código{' '}
              <span className="text-[var(--foreground)]/35">que llega a producción.</span>
            </h2>

            <p className="text-base leading-relaxed text-[var(--foreground)]/65">
              {bio}
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {highlights.map((item) => {
                const Icon = item.icon
                return (
                  <div
                    key={item.label}
                    className="group relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e1012] p-4 transition-colors duration-200 hover:border-cyan-400/35"
                  >
                    <div className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent transition-opacity group-hover:via-cyan-400/50" />
                    <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
                      <Icon size={16} />
                    </div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/35">
                      {item.label}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">{item.value}</p>
                    <p className="mt-0.5 text-xs text-white/40">{item.detail}</p>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Tarjeta de retrato con marco glass y acceso directo al CV */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-sm lg:ml-auto lg:mr-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-tr from-cyan-500/15 via-transparent to-white/[0.06] blur-xl"
              />
              <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0e1012]/95 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
                <div className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/50 to-transparent" />

                <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black">
                  <Image
                    src={photoSrc}
                    alt={`Foto de ${fullName}`}
                    fill
                    sizes="(max-width: 1024px) 384px, 340px"
                    className="object-cover"
                    priority
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1 backdrop-blur-md">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${available ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400'}`}
                    />
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/85">
                      {available ? 'Disponible' : 'En proyecto'}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 px-1 pb-0.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{fullName}</p>
                    <p className="truncate font-mono text-[11px] text-white/40">{location}</p>
                  </div>
                  <a
                    href="/api/cv"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 font-mono text-[11px] font-medium text-cyan-300 transition-colors hover:bg-cyan-400/20"
                  >
                    <IconFileDownload size={14} />
                    CV
                  </a>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
