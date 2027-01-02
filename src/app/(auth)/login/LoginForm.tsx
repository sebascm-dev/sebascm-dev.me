'use client'

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useRouter } from 'next/navigation'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import type { LoginResult } from '@/app/actions/auth'
import { LOGIN_PORTAL_KEY } from '@/components/admin/AdminPortalReveal'
import Glyphs, { scatter, type Position } from './Glyphs'
import { playBackspaceClick, playEnterClick, playKeyClick } from './sound'
import styles from './login.module.css'

type Phase = 'email' | 'password' | 'gather' | 'orbit' | 'opening'
const isGmail = (value: string) => /^[^\s@]+@gmail\.com$/i.test(value)

// contentEditable inserta espacios duros (\u00A0) al escribir espacios; los normalizamos a espacio normal
const readPlainText = (el: HTMLElement) =>
  (el.textContent ?? '').replace(/\u00A0/g, ' ').replace(/[\r\n]/g, '')

function placeCaretAtEnd(el: HTMLElement) {
  el.focus()
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(el)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}

async function requestLogin(email: string, password: string): Promise<LoginResult> {
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    })
    const data = (await response.json()) as LoginResult
    if (typeof data?.success === 'boolean') return data
    return { success: false, error: 'No se pudo conectar. Inténtalo de nuevo.' }
  } catch {
    return { success: false, error: 'No se pudo conectar. Inténtalo de nuevo.' }
  }
}

export default function LoginForm() {
  const router = useRouter()
  const reduced = useReducedMotion()
  const scene = useRef<HTMLFormElement>(null)
  const address = useRef<HTMLDivElement>(null)
  const secret = useRef<HTMLDivElement>(null)
  const prevEmailLen = useRef(0)
  const prevSecretLen = useRef(0)
  const [phase, setPhase] = useState<Phase>('email')
  const [email, setEmail] = useState('')
  const [letters, setLetters] = useState<Position[]>([])
  const [stars, setStars] = useState<Position[]>([])
  const [error, setError] = useState('')
  const editing = phase === 'email'
  const enteringPassword = phase === 'password'
  const busy = !editing && !enteringPassword
  const ready = isGmail(email)

  // Si ya hay sesión iniciada y /login llegó desde la caché cliente (staleTimes.static),
  // refresca para que el proxy redirija al panel sin mostrar el formulario caducado.
  useEffect(() => {
    if (document.cookie.split(';').some((part) => part.trim().startsWith('sb-'))) {
      router.refresh?.()
    }
  }, [router])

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

  // useLayoutEffect mueve el foco síncronamente antes del pintado al cambiar de paso:
  // así, aunque se empiece a teclear la contraseña justo al pulsar Intro, no se pierde ni una tecla.
  useLayoutEffect(() => {
    if (editing && address.current) {
      if (readPlainText(address.current) !== email) {
        address.current.textContent = email
      }
      placeCaretAtEnd(address.current)
    } else if (enteringPassword && secret.current) {
      secret.current.textContent = ''
      prevSecretLen.current = 0
      placeCaretAtEnd(secret.current)
    }
    // Solo al cambiar de fase: mientras escribe en `email`, el propio contentEditable lleva el cursor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, enteringPassword])

  function editEmail() {
    if (busy) return
    playBackspaceClick()
    if (secret.current) secret.current.textContent = ''
    prevSecretLen.current = 0
    setStars([])
    setError('')
    setPhase('email')
  }

  function syncAddress(raw: string) {
    const value = raw.slice(0, 254)
    if (value.length > prevEmailLen.current) playKeyClick()
    else if (value.length < prevEmailLen.current) playBackspaceClick()
    prevEmailLen.current = value.length
    setEmail(value)
    setLetters((prev) => scatter(prev, value.length))
    setError('')
  }

  function syncSecret(raw: string) {
    const value = raw.slice(0, 128)
    if (value.length > prevSecretLen.current) playKeyClick()
    else if (value.length < prevSecretLen.current) playBackspaceClick()
    prevSecretLen.current = value.length
    setStars((prev) => scatter(prev, value.length))
    setError('')
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>, target: 'email' | 'password') {
    event.preventDefault()
    const pasted = event.clipboardData.getData('text/plain').replace(/[\r\n]/g, '')
    if (!pasted) return
    const el = event.currentTarget
    const next = (readPlainText(el) + pasted).slice(0, target === 'email' ? 254 : 128)
    el.textContent = next
    placeCaretAtEnd(el)
    if (target === 'email') syncAddress(next)
    else syncSecret(next)
  }

  function handleBeforeInput(event: FormEvent<HTMLDivElement>) {
    const inputType = (event.nativeEvent as InputEvent).inputType
    if (inputType === 'insertParagraph' || inputType === 'insertLineBreak') {
      event.preventDefault()
      void submit()
    }
  }

  function handleAddressKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      void submit()
    }
  }

  function handleSecretKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      void submit()
      return
    }
    if (event.key === 'Escape' || (event.key === 'Backspace' && !readPlainText(event.currentTarget))) {
      event.preventDefault()
      editEmail()
    }
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (busy) return
    if (editing) {
      if (!ready) {
        setError('Escribe tu dirección de Gmail completa.')
        if (address.current) placeCaretAtEnd(address.current)
        return
      }
      playEnterClick()
      setError('')
      setPhase('password')
      return
    }

    const field = secret.current
    const secretValue = field ? readPlainText(field) : ''
    if (!secretValue) {
      setError('Escribe tu contraseña.')
      if (field) placeCaretAtEnd(field)
      return
    }

    playEnterClick()
    // Start verification immediately via /api/auth/login (no automatic LoginPage RSC redirect).
    if (field) {
      field.textContent = ''
      field.blur()
    }
    prevSecretLen.current = 0
    const starCount = secretValue.length
    const result = requestLogin(email, secretValue).then((res) => {
      // En cuanto la cookie queda establecida, precargamos /admin en paralelo a la órbita
      // para que el salto al acabar la animación mínima sea inmediato.
      if (res.success && !reduced) router.prefetch?.('/admin')
      return res
    })
    setError('')
    setPhase('gather')
    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
    if (!reduced) await wait(340)
    if (!scene.current) return
    const orbitStart = performance.now()
    setPhase('orbit')
    const [response] = await Promise.all([result, reduced ? Promise.resolve() : wait(460)])
    if (!scene.current) return
    if (!response.success) {
      setStars([])
      setPhase('password')
      setError(response.error)
      return
    }
    // Las estrellas siguen orbitando mientras /admin termina de cargar.
    // Solo cuando /admin ya está montado detrás, AdminPortalReveal comprime al centro y expande.
    setPhase('opening')
    if (!reduced) {
      try {
        sessionStorage.setItem(
          LOGIN_PORTAL_KEY,
          JSON.stringify({ ts: Date.now(), count: starCount, orbitStart })
        )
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
        if (!busy && event.target === event.currentTarget) {
          const active = (editing ? address : secret).current
          if (active) placeCaretAtEnd(active)
        }
      }}
    >
      <p id="instructions" className="sr-only">
        Escribe tu Gmail y pulsa Intro. Después escribe la contraseña y pulsa Intro para entrar.
        Pulsa Escape para cambiar el correo.
      </p>
      {editing && (
        <div
          key="step-address"
          ref={address}
          className={styles.input}
          role="textbox"
          aria-label="Correo electrónico"
          aria-describedby="instructions"
          aria-multiline="false"
          contentEditable
          suppressContentEditableWarning
          tabIndex={0}
          inputMode="email"
          enterKeyHint="next"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          onBeforeInput={handleBeforeInput}
          onPaste={(event) => handlePaste(event, 'email')}
          onKeyDown={handleAddressKeyDown}
          onInput={(event) => {
            const raw = event.currentTarget.textContent ?? ''
            if (/[\r\n]/.test(raw)) {
              const clean = readPlainText(event.currentTarget)
              event.currentTarget.textContent = clean
              placeCaretAtEnd(event.currentTarget)
              syncAddress(clean)
              void submit()
              return
            }
            syncAddress(readPlainText(event.currentTarget))
          }}
        />
      )}
      {enteringPassword && (
        <div
          key="step-secret"
          ref={secret}
          className={`${styles.input} ${styles.secret}`}
          role="textbox"
          aria-label="Contraseña"
          aria-multiline="false"
          contentEditable
          suppressContentEditableWarning
          tabIndex={0}
          enterKeyHint="go"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          onBeforeInput={handleBeforeInput}
          onPaste={(event) => handlePaste(event, 'password')}
          onKeyDown={handleSecretKeyDown}
          onInput={(event) => {
            const raw = event.currentTarget.textContent ?? ''
            if (/[\r\n]/.test(raw)) {
              const clean = readPlainText(event.currentTarget)
              event.currentTarget.textContent = clean
              placeCaretAtEnd(event.currentTarget)
              syncSecret(clean)
              void submit()
              return
            }
            syncSecret(readPlainText(event.currentTarget))
          }}
        />
      )}

      <Glyphs positions={letters} text={email} mode={!editing ? 'above' : ready ? 'line' : 'loose'} />
      {!editing && <div className={styles.flash} aria-hidden />}
      {!editing && (
        <Glyphs positions={stars} mode={enteringPassword ? 'loose' : phase === 'gather' ? 'line' : 'ring'} />
      )}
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
                onClick={() => {
                  if (secret.current) placeCaretAtEnd(secret.current)
                }}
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
