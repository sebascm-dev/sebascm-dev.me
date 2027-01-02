'use client'

// Confirmaciones del panel, con el aspecto del resto y sin parar la página
// como hace `window.confirm`.

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { Button } from '.'
import css from './ui.module.css'

export type Question = {
  title: string
  /** Qué va a pasar y si se puede deshacer. */
  description: string
  /** El verbo del botón: «Eliminar ficha», no «Aceptar». */
  action: string
  danger?: boolean
  onConfirm: () => void
}

type Ask = (question: Question) => void

// Fuera del panel (en un test, por ejemplo) se pregunta con el diálogo del navegador.
const askBrowser: Ask = ({ title, description, onConfirm }) => {
  if (window.confirm(`${title}\n\n${description}`)) onConfirm()
}

const ConfirmContext = createContext<Ask>(askBrowser)

export const useConfirm = () => useContext(ConfirmContext)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [question, setQuestion] = useState<Question | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const currentRef = useRef<Question | null>(null)
  const id = useId()
  const ask = useCallback<Ask>((next) => {
    currentRef.current = next
    setQuestion(next)
  }, [])

  useEffect(() => {
    if (question && !dialog.current?.open) dialog.current?.showModal()
  }, [question])

  // Cierra el diálogo si el usuario navega con atrás/adelante del navegador (`onClose` limpia el estado).
  useEffect(() => {
    if (dialog.current?.open) dialog.current.close()
  }, [pathname])

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <dialog
        ref={dialog}
        className={css.dialog}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        onClose={() => {
          // Si `onConfirm` encadenó otra confirmación sincrónicamente, el evento `close`
          // asíncrono de la anterior no debe vaciar la nueva.
          if (!dialog.current?.open && currentRef.current === question) {
            currentRef.current = null
            setQuestion(null)
          }
        }}
        onClick={(event) => {
          // El propio diálogo solo recibe el clic cuando se pulsa fuera de su contenido.
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
      >
        {question && (
          <>
            <div className="p-6">
              <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight text-balance">
                {question.title}
              </h2>
              <p id={`${id}-text`} className="mt-3 text-sm leading-relaxed whitespace-pre-line text-muted">
                {question.description}
              </p>
            </div>
            <div className="flex justify-between gap-3 border-t border-line bg-canvas p-4">
              {/* Lo primero que recibe el foco es la salida segura. */}
              <Button autoFocus onClick={() => dialog.current?.close()}>
                Cancelar
              </Button>
              <Button
                variant={question.danger ? 'danger' : 'primary'}
                onClick={() => {
                  const confirm = question.onConfirm
                  currentRef.current = null
                  setQuestion(null)
                  dialog.current?.close()
                  confirm()
                }}
              >
                {question.action}
              </Button>
            </div>
          </>
        )}
      </dialog>
    </ConfirmContext.Provider>
  )
}
