'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useReducedMotion } from 'framer-motion'
import { login } from '@/app/actions/auth'
import Glyphs, { scatter, type Position } from './Glyphs'
import styles from './login.module.css'

type Phase = 'email' | 'password' | 'gather' | 'orbit' | 'collapse' | 'open'
const isGmail = (value: string) => /^[^\s@]+@gmail\.com$/i.test(value)

export default function LoginForm() {
  const router = useRouter()
  const reduced = useReducedMotion()
  const scene = useRef<HTMLFormElement>(null)
  const address = useRef<HTMLInputElement>(null)
  const secret = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<Phase>('email')
  const [email, setEmail] = useState('')
  const [letters, setLetters] = useState<Position[]>([])
  const [stars, setStars] = useState<Position[]>([])
  const [error, setError] = useState('')
  const editing = phase === 'email'
  const busy = !editing && phase !== 'password'
  const ready = isGmail(email)
  const finished = phase === 'collapse' || phase === 'open'

  // Keep the centre above the on-screen keyboard, including on mobile Safari.
  useEffect(() => {
    const viewport = window.visualViewport
    const form = scene.current
    if (!viewport || !form) return
    const resize = () => {
      form.style.height = viewport.height + 'px'
      form.style.top = viewport.offsetTop + 'px'
    }
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', resize)
    }
  }, [])

  function editEmail() {
    if (busy) return
    if (secret.current) secret.current.value = ''
    setStars([])
    setError('')
    setPhase('email')
    address.current?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !secret.current || !address.current) return
    if (editing) {
      if (!ready || !address.current.validity.valid) {
        setError('Escribe tu dirección de Gmail completa.')
        address.current.focus()
        return
      }
      setError('')
      setPhase('password')
      secret.current.focus()
      return
    }
    if (!secret.current.value) {
      setError('Escribe tu contraseña.')
      secret.current.focus()
      return
    }

    // Start verification immediately. Only the animation waits for the other track.
    const field = secret.current
    const result = login(email, field.value).catch(() => ({
      success: false as const, error: 'No se pudo conectar. Inténtalo de nuevo.',
    }))
    setError('')
    setPhase('gather')
    field.blur()
    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    if (!reduced) await wait(340)
    if (!scene.current) return
    setPhase('orbit')
    const [response] = await Promise.all([result, reduced ? Promise.resolve() : wait(480)])
    if (!scene.current) return
    field.value = ''
    if (!response.success) {
      setStars([])
      setPhase('password')
      setError(response.error)
      field.focus()
      return
    }
    router.prefetch('/admin')
    setPhase('collapse')
    if (!reduced) await wait(300)
    if (!scene.current) return
    setPhase('open')
    if (!reduced && !document.startViewTransition) await wait(430)
    if (scene.current) router.replace('/admin', { transitionTypes: ['login-success'] })
  }

  return (
    <form
      ref={scene}
      className={styles.scene}
      data-phase={phase}
      onSubmit={submit}
      method="post"
      noValidate
      aria-busy={busy}
      aria-label="Acceso al panel"
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) (editing ? address : secret).current?.focus()
      }}
    >
      <p id="instructions" className="sr-only">
        Escribe tu Gmail y pulsa Intro. Después escribe la contraseña y pulsa Intro para entrar.
        Pulsa Escape para cambiar el correo.
      </p>
      <input
        ref={address}
        className={styles.input}
        type="email"
        aria-label="Correo electrónico"
        aria-describedby="instructions"
        autoFocus
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="next"
        maxLength={254}
        readOnly={!editing}
        tabIndex={editing ? 0 : -1}
        onChange={(e) => {
          const value = e.target.value
          setEmail(value)
          setLetters(scatter(letters, value.length))
          setError('')
        }}
      />
      <input
        ref={secret}
        className={styles.input}
        type="password"
        aria-label="Contraseña"
        autoComplete="current-password"
        enterKeyHint="go"
        tabIndex={phase === 'password' ? 0 : -1}
        readOnly={busy}
        onChange={(e) => {
          setStars(scatter(stars, e.target.value.length))
          setError('')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' || (event.key === 'Backspace' && !event.currentTarget.value)) {
            event.preventDefault()
            editEmail()
          }
        }}
      />

      <Glyphs positions={letters} text={email} mode={!editing ? 'above' : ready ? 'line' : 'loose'} />
      {!editing && <div className={styles.flash} aria-hidden />}
      {!editing && (
        <Glyphs positions={stars} mode={phase === 'password' ? 'loose' : phase === 'gather' ? 'line' : 'ring'} />
      )}
      {finished && <div className={styles.portal} aria-hidden />}
      {phase === 'password' && (
        <button type="button" className={styles.edit} onClick={editEmail} aria-label="Cambiar correo" />
      )}
      <div className={styles.controls}>
        {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
        {!busy && (
          <>
            <button
              type="submit"
              aria-label={editing ? 'Continuar' : 'Entrar'}
              className={(editing && !ready) || (!editing && !stars.length) || error ? 'sr-only' : styles.confirm}
            >
              {editing ? 'Intro' : 'Entrar'} ↵
            </button>
            {!editing && !stars.length && !error && (
              <button
                type="button"
                className={styles.confirm}
                onClick={() => secret.current?.focus()}
              >
                Contraseña
              </button>
            )}
          </>
        )}
      </div>
      <span className="sr-only" role="status">{busy ? 'Entrando…' : ''}</span>
    </form>
  )
}
