'use client'

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useRouter } from 'next/navigation'
import { useReducedMotion } from 'framer-motion'
import { login } from '@/app/actions/auth'
import { LOGIN_PORTAL_KEY } from '@/components/admin/AdminPortalReveal'
import Glyphs, { scatter, type Position } from './Glyphs'
import { playBackspaceClick, playEnterClick, playKeyClick } from './sound'
import styles from './login.module.css'

type Phase = 'email' | 'password' | 'gather' | 'orbit' | 'collapse' | 'open'
const isGmail = (value: string) => /^[^\s@]+@gmail\.com$/i.test(value)

const readPlainText = (el: HTMLElement) => (el.textContent ?? '').replace(/[\r\n]/g, '')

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

export default function LoginForm() {
  const router = useRouter()
  const reduced = useReducedMotion()
  const scene = useRef<HTMLFormElement>(null)
  const address = useRef<HTMLDivElement>(null)
  const secret = useRef<HTMLDivElement>(null)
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

  // Usamos superficies contentEditable (no <input>) para que Chromium nunca
  // lance ni el gestor de contraseñas ni "Gestiona tus direcciones...".
  useEffect(() => {
    if (editing && address.current) {
      if (readPlainText(address.current) !== email) {
        address.current.textContent = email
      }
      placeCaretAtEnd(address.current)
    } else if (enteringPassword && secret.current) {
      secret.current.textContent = ''
      placeCaretAtEnd(secret.current)
    }
    // Solo al cambiar de fase: mientras escribe en `email`, el propio contentEditable lleva el cursor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, enteringPassword])

  function editEmail() {
    if (busy) return
    playBackspaceClick()
    if (secret.current) secret.current.textContent = ''
    setStars([])
    setError('')
    setPhase('email')
  }

  function syncAddress(raw: string) {
    const value = raw.slice(0, 254)
    if (value.length > email.length) playKeyClick()
    else if (value.length < email.length) playBackspaceClick()
    setEmail(value)
    setLetters((prev) => scatter(prev, value.length))
    setError('')
  }

  function syncSecret(raw: string) {
    const value = raw.slice(0, 128)
    setStars((prev) => {
      if (value.length > prev.length) playKeyClick()
      else if (value.length < prev.length) playBackspaceClick()
      return scatter(prev, value.length)
    })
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
    // Start verification immediately. Only the animation waits for the other track.
    if (field) {
      field.textContent = ''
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
              const clean = raw.replace(/[\r\n]/g, '')
              event.currentTarget.textContent = clean
              placeCaretAtEnd(event.currentTarget)
              syncAddress(clean)
              void submit()
              return
            }
            syncAddress(raw)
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
              const clean = raw.replace(/[\r\n]/g, '')
              event.currentTarget.textContent = clean
              placeCaretAtEnd(event.currentTarget)
              syncSecret(clean)
              void submit()
              return
            }
            syncSecret(raw)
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
