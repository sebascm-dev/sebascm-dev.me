'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { login, type LoginResult } from '@/app/actions/auth'
import { IconArrowRight, IconEye, IconEyeOff, IconLoader2 } from '@tabler/icons-react'

type FormStatus = 'idle' | 'pending' | 'error'

export default function LoginForm() {
  const router = useRouter()
  const passwordRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<FormStatus>('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const [password, setPassword] = useState('')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (status === 'pending') return
    setVisible(false)
    setStatus('pending')
    setErrorMsg('')

    let result: LoginResult
    try {
      result = await login(email, password)
    } catch {
      // The Server Action never ran: network down or server unavailable
      setStatus('error')
      setErrorMsg('No se pudo conectar. Inténtalo de nuevo.')
      return
    }

    if (!result.success) {
      setStatus('error')
      setErrorMsg(result.error)
      // Clear password, keep email
      setPassword('')
      passwordRef.current?.focus()
      return
    }

    router.push('/admin')
    // Refresh so Server Components re-render with the new session cookies
    router.refresh()
  }

  const isPending = status === 'pending'

  const field = 'h-12 w-full rounded-lg border border-white/15 bg-white/[0.035] px-3.5 text-base text-white placeholder:text-zinc-500 transition-colors hover:border-white/30 focus:border-cyan-300/80 focus:outline-none read-only:opacity-70 [color-scheme:dark]'

  return (
    <form onSubmit={handleSubmit} aria-busy={isPending} className="w-full max-w-[23rem]">
      <h1 className="mb-10 text-4xl font-semibold tracking-[-0.05em] text-white sm:text-[2.5rem]">
        Acceso al panel
      </h1>
      <label htmlFor="email" className="mb-2 block text-sm font-medium text-zinc-300">
        Correo electrónico
      </label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        readOnly={isPending}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="nombre@ejemplo.com"
        className={field}
      />

      <label htmlFor="password" className="mt-6 mb-2 block text-sm font-medium text-zinc-300">
        Contraseña
      </label>
      <div className="relative">
        <input
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          ref={passwordRef}
          autoComplete="current-password"
          required
          readOnly={isPending}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={field + ' pr-12'}
        />
        <button
          type="button"
          disabled={isPending}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onClick={() => setVisible(!visible)}
          className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-lg text-zinc-400 hover:text-white focus-visible:outline-cyan-300"
        >
          {visible ? <IconEyeOff size={19} /> : <IconEye size={19} />}
        </button>
      </div>

      {status === 'error' && (
        <p role="alert" className="mt-4 text-sm text-red-300">{errorMsg}</p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="mt-8 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-zinc-100 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300 disabled:cursor-wait disabled:bg-zinc-300"
      >
        {isPending ? (
          <><IconLoader2 size={18} aria-hidden className="motion-safe:animate-spin" /> Entrando…</>
        ) : (
          <>Entrar <IconArrowRight size={18} aria-hidden /></>
        )}
      </button>
    </form>
  )
}
