'use client'

import { useEffect, useEffectEvent, useRef, useState, useTransition } from 'react'
import { updateProfile } from '@/app/actions/profile'
import { problem } from '@/components/admin/old-version'
import { Button, Status } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { useUnsavedGuard } from '@/components/admin/useUnsavedGuard'
import { toast } from '@/lib/toast'
import { CvPanel } from './CvPanel'
import { profileColumns } from './columns'
import { ProfileForm, type Profile } from './ProfileForm'

/** Lo que hay escrito, en un texto que se pueda comparar. */
const snapshot = (data: FormData) =>
  JSON.stringify([...data].map(([name, value]) => [name, typeof value === 'string' ? value : value.name]))

export function ProfileLayout({ initialData }: { initialData: Profile | null }) {
  const form = useRef<HTMLFormElement>(null)
  const saved = useRef('')
  const [dirty, setDirty] = useState(false)
  // Al descartar, el formulario se monta de nuevo con lo último guardado.
  const [version, setVersion] = useState(0)
  const [pending, start] = useTransition()
  useUnsavedGuard(dirty && !pending)

  useEffect(() => {
    saved.current = snapshot(new FormData(form.current!))
  }, [version])

  const check = () => setDirty(snapshot(new FormData(form.current!)) !== saved.current)

  function save() {
    const element = form.current!
    if (pending || !element.reportValidity()) return
    const data = new FormData(element)
    start(async () => {
      try {
        const result = await updateProfile(data)
        if (!result.success) return void toast.error(result.error ?? 'No se pudo guardar.')
        // La foto ya está subida: se suelta el archivo para no mandarlo otra vez.
        const photo = element.elements.namedItem('avatar')
        if (photo instanceof HTMLInputElement) photo.value = ''
        data.set('avatar', new File([], ''))
        saved.current = snapshot(data)
        check()
        toast.success('Perfil guardado')
      } catch (error) {
        toast.error(problem(error, 'No se pudo guardar. Comprueba la conexión.'))
      }
    })
  }

  const onSaveKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 's') return
    event.preventDefault()
    if (!event.repeat) save()
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => onSaveKey(event)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <Page
      title="Perfil"
      width="form"
      actions={
        <>
          {dirty && (
            <>
              <span role="status" className="mr-2 max-md:hidden">
                <Status tone="warn">Cambios sin guardar</Status>
              </span>
              <Button
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  setVersion((n) => n + 1)
                  setDirty(false)
                }}
              >
                Descartar
              </Button>
            </>
          )}
          <Button variant={dirty ? 'primary' : 'secondary'} pending={pending} title="Guardar (Ctrl S)" onClick={save}>
            {pending ? 'Guardando…' : 'Guardar'}
          </Button>
        </>
      }
    >
      <div className={profileColumns}>
        <ProfileForm key={version} ref={form} initialData={initialData} onChange={check} onSubmit={save} />
        <CvPanel cvUrl={initialData?.cvUrl ?? null} />
      </div>
    </Page>
  )
}
