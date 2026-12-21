'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useReducedMotion } from 'framer-motion'
import { login } from '@/app/actions/auth'
import { LOGIN_PORTAL_KEY } from '@/components/admin/AdminPortalReveal'
import Glyphs, { scatter, type Position } from './Glyphs'
import { playBackspaceClick, playEnterClick, playKeyClick } from './sound'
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
  const enteringPassword = phase === 'password'
  const busy = !editing && !enteringPassword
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

  // Solo montamos un input por fase y sin type="password"/autoComplete de login
  // para evitar que el gestor de contraseñas de Chrome tape la pantalla.
  useEffect(() => {
    if (editing && address.current) {
      address.current.focus()
      const end = address.current.value.length
      address.current.setSelectionRange(end, end)
    } else if (enteringPassword && secret.current) {
      secret.current.focus()
    }
  }, [editing, enteringPassword])

  function editEmail() {
    if (busy) return
    playBackspaceClick()
    if (secret.current) secret.current.value = ''
    setStars([])
    setError('')
    setPhase('email')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (editing) {
      if (!ready) {
        setError('Escribe tu dirección de Gmail completa.')
        address.current?.focus()
        return
      }
      playEnterClick()
      setError('')
      setPhase('password')
      return
    }

    const field = secret.current
    const secretValue = field?.value ?? ''
    if (!secretValue) {
      setError('Escribe tu contraseña.')
      field?.focus()
      return
    }

    playEnterClick()

    // Start verification immediately. Only the animation waits for the other track.
    if (field) {
      field.value = ''
      field.blur()
    }
    const result = login(email, secretValue).catch(() => ({
      success: false as const, error: 'No se pudo conectar. Inténtalo de nuevo.',
    }))
    setError('')
    setPhase('gather')
    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    if (!reduced) await wait(340)
    if (!scene.current) return
    setPhase('orbit')
    const [response] = await Promise.all([result, reduced ? Promise.resolve() : wait(480)])
    if (!scene.current) return
    if (!response.success) {
      setStars([])
      setPhase('password')
      setError(response.error)
      return
    }
    router.prefetch('/admin')
    setPhase('collapse')
    if (!reduced) await wait(540)
    if (!scene.current) return
    setPhase('open')
    if (!reduced) {
      try {
        sessionStorage.setItem(LOGIN_PORTAL_KEY, String(Date.now()))
      } catch {}
    }
    router.replace('/admin')
  }

  return (
    <form
      ref={scene}
      className={styles.scene}
      data-phase={phase}
      onSubmit={submit}
      autoComplete="off"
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
      {editing && (
        <input
          key="step-address"
          ref={address}
          className={styles.input}
          type="text"
          inputMode="email"
          aria-label="Correo electrónico"
          aria-describedby="instructions"
          aria-autocomplete="none"
          autoFocus
          autoComplete="nope"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-bwignore="true"
          data-form-type="other"
          enterKeyHint="next"
          maxLength={254}
          value={email}
          onChange={(e) => {
            const value = e.target.value
            if (value.length > email.length) playKeyClick()
            else if (value.length < email.length) playBackspaceClick()
            setEmail(value)
            setLetters(scatter(letters, value.length))
            setError('')
          }}
        />
      )}
      {enteringPassword && (
        <input
          key="step-secret"
          ref={secret}
          className={`${styles.input} ${styles.secret}`}
          type="text"
          aria-label="Contraseña"
          aria-autocomplete="none"
          autoFocus
          autoComplete="nope"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          data-bwignore="true"
          data-form-type="other"
          enterKeyHint="go"
          onChange={(e) => {
            const nextLength = e.target.value.length
            if (nextLength > stars.length) playKeyClick()
            else if (nextLength < stars.length) playBackspaceClick()
            setStars(scatter(stars, nextLength))
            setError('')
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' || (event.key === 'Backspace' && !event.currentTarget.value)) {
              event.preventDefault()
              editEmail()
            }
          }}
        />
      )}

      <Glyphs positions={letters} text={email} mode={!editing ? 'above' : ready ? 'line' : 'loose'} />
      {!editing && <div className={styles.flash} aria-hidden />}
      {!editing && (
        <Glyphs positions={stars} mode={enteringPassword ? 'loose' : phase === 'gather' ? 'line' : 'ring'} />
      )}
      {finished && <div className={styles.core} aria-hidden />}
      {enteringPassword && (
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
