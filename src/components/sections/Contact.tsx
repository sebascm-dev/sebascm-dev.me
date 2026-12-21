'use client'

import { useState } from 'react'
import { toast } from '@/lib/toast'
import { sendContactEmail } from '@/app/actions/contact'
import { about } from '@/data/about'
import { SiGithub } from 'react-icons/si'
import { FaLinkedin } from 'react-icons/fa'
import {
  IconArrowUpRight,
  IconCheck,
  IconCopy,
  IconFileDownload,
  IconMail,
  IconSend,
  IconClock,
} from '@tabler/icons-react'
import AnimatedInput from '@/components/ui/AnimatedInput'
import AnimatedTextarea from '@/components/ui/AnimatedTextarea'
import type { profile as profileTable } from '@/lib/schema'
import type { InferSelectModel } from 'drizzle-orm'

type Profile = InferSelectModel<typeof profileTable>

interface ContactProps {
  profile?: Profile | null
}

interface FormState {
  name: string
  email: string
  message: string
}

export default function Contact({ profile }: ContactProps) {
  const [form, setForm] = useState<FormState>({ name: '', email: '', message: '' })
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const contactEmail = profile?.email || about.email
  const githubUrl = profile?.github || about.github
  const linkedinUrl = profile?.linkedin || about.linkedin
  const available = profile?.available ?? true

  const validate = (): string => {
    if (!form.name.trim()) return 'El nombre es obligatorio.'
    if (!form.email.trim()) return 'El email es obligatorio.'
    if (!form.message.trim()) return 'El mensaje es obligatorio.'
    return ''
  }

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(contactEmail)
      setCopied(true)
      toast.success('Correo copiado al portapapeles.')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('No se pudo copiar el correo.')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const validationError = validate()
    if (validationError) {
      toast.warning(validationError)
      return
    }
    setLoading(true)

    const result = await sendContactEmail(form)
    setLoading(false)

    if (result.success) {
      toast.success('¡Mensaje enviado! Te responderé lo antes posible.')
      setForm({ name: '', email: '', message: '' })
    } else {
      toast.error(result.error ?? 'No se pudo enviar el mensaje.')
    }
  }

  return (
    <section id="contacto" className="relative z-10 border-t border-[var(--border)] bg-[var(--background)] py-28">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-72 w-[40rem] -translate-x-1/2 rounded-full bg-cyan-500/[0.04] blur-3xl"
      />

      <div className="relative mx-auto w-full max-w-5xl px-6">
        <div className="mb-14 flex items-center gap-4">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-[var(--accent)]">
            03 · Contacto
          </p>
          <div className="h-px flex-1 bg-gradient-to-r from-[var(--accent)]/30 via-white/[0.06] to-transparent" />
        </div>

        <div className="grid gap-10 lg:grid-cols-12">
          {/* Columna izquierda: propuesta y canales directos */}
          <div className="flex flex-col justify-between gap-8 lg:col-span-5">
            <div>
              <h2 className="mb-4 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
                ¿Hablamos de tu{' '}
                <span className="text-[var(--foreground)]/35">próximo proyecto?</span>
              </h2>
              <p className="text-sm leading-relaxed text-[var(--foreground)]/60 sm:text-base">
                Si tienes una web o producto en mente, buscas colaboración técnica o quieres comentarme una oportunidad, escríbeme sin compromiso.
              </p>

              {/* Estado y tiempo de respuesta */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 font-mono text-[11px] text-emerald-300">
                  <span className={`h-1.5 w-1.5 rounded-full ${available ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400'}`} />
                  {available ? 'Disponible ahora' : 'Agenda limitada'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-white/40">
                  <IconClock size={13} />
                  Respuesta habitual &lt; 24 h
                </span>
              </div>
            </div>

            {/* Tarjetas de canales */}
            <div className="flex flex-col gap-2.5">
              {/* Email con copia rápida */}
              <div className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0e1012] p-3.5 transition-colors hover:border-cyan-400/35">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
                  <IconMail size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">Email directo</p>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="block truncate text-sm font-medium text-white/85 transition-colors hover:text-cyan-300"
                  >
                    {contactEmail}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  aria-label="Copiar correo"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-white/55 transition-colors hover:border-cyan-400/40 hover:text-cyan-300"
                >
                  {copied ? <IconCheck size={14} className="text-emerald-400" /> : <IconCopy size={14} />}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0e1012] p-3.5 transition-colors hover:border-cyan-400/35"
                >
                  <SiGithub size={17} className="shrink-0 text-white/55 transition-colors group-hover:text-white" />
                  <span className="text-sm font-medium text-white/75 transition-colors group-hover:text-white">GitHub</span>
                  <IconArrowUpRight
                    size={15}
                    className="ml-auto text-white/30 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-300"
                  />
                </a>

                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0e1012] p-3.5 transition-colors hover:border-cyan-400/35"
                >
                  <FaLinkedin size={17} className="shrink-0 text-white/55 transition-colors group-hover:text-white" />
                  <span className="text-sm font-medium text-white/75 transition-colors group-hover:text-white">LinkedIn</span>
                  <IconArrowUpRight
                    size={15}
                    className="ml-auto text-white/30 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-300"
                  />
                </a>
              </div>

              <a
                href="/api/cv"
                className="group flex items-center gap-3 rounded-xl border border-cyan-400/25 bg-cyan-400/[0.07] p-3.5 transition-colors hover:border-cyan-400/45 hover:bg-cyan-400/[0.12]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-400/25 bg-cyan-400/15 text-cyan-300">
                  <IconFileDownload size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-cyan-200">Descargar CV</p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-300/60">Formato PDF actualizado</p>
                </div>
                <IconArrowUpRight
                  size={16}
                  className="text-cyan-300/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </a>
            </div>
          </div>

          {/* Columna derecha: tarjeta glass del formulario */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1012]/95 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.55)] sm:p-8">
              <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-cyan-400/[0.03] via-transparent to-transparent" />

              <div className="relative">
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-white">Envíame un mensaje</h3>
                  <p className="mt-1 text-xs text-white/45">
                    Cuéntame el contexto, plazos o cualquier detalle que ayude a arrancar la conversación.
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="name" className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-white/50">
                        Nombre
                      </label>
                      <AnimatedInput
                        id="name"
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="w-full rounded-xl border border-white/[0.09] bg-black/50 px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-white/25 transition-colors focus:border-[var(--accent)]"
                        placeholder="Tu nombre"
                      />
                    </div>

                    <div>
                      <label htmlFor="email" className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-white/50">
                        Email
                      </label>
                      <AnimatedInput
                        id="email"
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        className="w-full rounded-xl border border-white/[0.09] bg-black/50 px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-white/25 transition-colors focus:border-[var(--accent)]"
                        placeholder="tu@email.com"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="message" className="mb-2 block font-mono text-[11px] uppercase tracking-wider text-white/50">
                      Mensaje
                    </label>
                    <AnimatedTextarea
                      id="message"
                      rows={5}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      className="w-full rounded-xl border border-white/[0.09] bg-black/50 px-4 py-3 text-sm text-[var(--foreground)] placeholder:text-white/25 transition-colors focus:border-[var(--accent)]"
                      placeholder="Cuéntame en qué puedo ayudarte..."
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl border border-[var(--accent)]/50 bg-[var(--accent)] px-6 py-3.5 text-sm font-semibold text-[#061014] shadow-[0_10px_28px_rgba(34,211,238,0.2)] transition-all hover:brightness-110 disabled:opacity-50 sm:w-auto sm:self-end"
                  >
                    <IconSend size={15} />
                    {loading ? 'Enviando...' : 'Enviar'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
